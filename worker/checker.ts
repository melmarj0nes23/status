export interface CheckResult {
  isAlive: boolean;
  statusCode: number | null;
  latencyMs: number;
  errorMessage: string | null;
}

export interface ProjectRow {
  id: number;
  name: string;
  url: string;
  category: string;
  description: string;
  is_alive: number | null;
  status_code: number | null;
  latency_ms: number | null;
  error_message: string | null;
  last_checked_at: string | null;
}

// Keep each cron run safely below Cloudflare Workers Free Tier's 50 subrequest limit.
export const MAX_BATCH_SIZE = 20;
// Self-imposed daily check cap (~60k D1 rows_written including updates & indexes, safely under 100k free limit)
export const DAILY_CHECK_CAP = 6000;

function detectBotProtection(response: Response): string | null {
  const vercelMitigated = response.headers.get('x-vercel-mitigated');
  const cfMitigated = response.headers.get('cf-mitigated');
  if (
    vercelMitigated ||
    response.headers.has('x-vercel-challenge-token') ||
    cfMitigated?.toLowerCase() === 'challenge' ||
    response.status === 429
  ) {
    return `Bot Protection (HTTP ${response.status})`;
  }

  return null;
}

/**
 * Checks whether a project URL responds with a healthy HTTP status (200-399).
 * Uses HEAD first for minimal bandwidth and falls back to GET on 405/501.
 */
export async function checkProjectUrl(
  url: string,
  timeoutMs = 8000,
  fetchImpl: typeof fetch = fetch
): Promise<CheckResult> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response = await fetchImpl(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'BetterGov-Status-Monitor/1.0' },
    });

    if (response.status === 405 || response.status === 501) {
      response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'BetterGov-Status-Monitor/1.0' },
      });
    }

    const latencyMs = Date.now() - start;
    const isAlive = response.status >= 200 && response.status < 400;
    const botProtection = !isAlive ? detectBotProtection(response) : null;

    return {
      isAlive,
      statusCode: response.status,
      latencyMs,
      errorMessage: isAlive
        ? null
        : botProtection ?? `HTTP ${response.status} ${response.statusText}`.trim(),
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Timeout after ${timeoutMs}ms`
          : err.message
        : 'Unknown network error';

    return {
      isAlive: false,
      statusCode: null,
      latencyMs,
      errorMessage: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks up to `batchSize` projects (oldest checked first) and persists results to D1.
 * When `respectIntervals` is true, only checks items due per category interval:
 * - Public API: every 15 minutes
 * - BetterLGU: every 20 minutes
 * - Projects (all others): every 10 minutes
 */
export async function runCheckBatch(
  db: D1Database,
  batchSize = MAX_BATCH_SIZE,
  fetchImpl: typeof fetch = fetch,
  respectIntervals = true,
  runPrune = false
): Promise<{ checked: number; alive: number; dead: number }> {
  if (respectIntervals) {
    const todayRow = await db
      .prepare(`SELECT count FROM daily_check_counts WHERE day = date('now')`)
      .first<{ count: number }>();
    if ((todayRow?.count ?? 0) >= DAILY_CHECK_CAP) {
      return { checked: 0, alive: 0, dead: 0 };
    }
  }

  const whereClause = respectIntervals
    ? `WHERE last_checked_at IS NULL
         OR (category = 'Public API' AND last_checked_at <= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-15 minutes'))
         OR (category = 'BetterLGU' AND last_checked_at <= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-20 minutes'))
         OR (category NOT IN ('Public API', 'BetterLGU') AND last_checked_at <= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-10 minutes'))`
    : '';

  const { results } = await db
    .prepare(
      `SELECT id, name, url, category, description, is_alive, status_code, latency_ms, error_message, last_checked_at
       FROM projects
       ${whereClause}
       ORDER BY last_checked_at ASC NULLS FIRST, id ASC
       LIMIT ?1`
    )
    .bind(batchSize)
    .all<ProjectRow>();

  if (!results || results.length === 0) {
    return { checked: 0, alive: 0, dead: 0 };
  }

  const checks = await Promise.all(
    results.map(async (project) => ({
      project,
      result: await checkProjectUrl(project.url, 8000, fetchImpl),
    }))
  );

  const nowIso = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  let alive = 0;
  let dead = 0;

  for (const { project, result } of checks) {
    const aliveInt = result.isAlive ? 1 : 0;
    if (result.isAlive) {
      alive += 1;
    } else {
      dead += 1;
    }

    statements.push(
      db
        .prepare(
          `UPDATE projects
           SET is_alive = ?1,
               status_code = ?2,
               latency_ms = ?3,
               error_message = ?4,
               last_checked_at = ?5,
               updated_at = datetime('now')
           WHERE id = ?6`
        )
        .bind(
          aliveInt,
          result.statusCode,
          result.latencyMs,
          result.errorMessage,
          nowIso,
          project.id
        )
    );

    statements.push(
      db
        .prepare(
          `INSERT INTO check_logs (project_id, is_alive, status_code, latency_ms, error_message, checked_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
        )
        .bind(
          project.id,
          aliveInt,
          result.statusCode,
          result.latencyMs,
          result.errorMessage,
          nowIso
        )
    );
  }

  // Track daily check count in O(1) without scanning check_logs
  statements.push(
    db
      .prepare(
        `INSERT INTO daily_check_counts (day, count) VALUES (date('now'), ?1)
         ON CONFLICT(day) DO UPDATE SET count = count + ?1`
      )
      .bind(checks.length)
  );

  // Prune healthy logs older than 3 days (and dead logs older than 30 days) once per hour
  if (runPrune) {
    statements.push(
      db.prepare(
        `DELETE FROM check_logs WHERE is_alive = 1 AND checked_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-3 days')`
      )
    );
    statements.push(
      db.prepare(
        `DELETE FROM check_logs WHERE is_alive = 0 AND checked_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 days')`
      )
    );
  }

  await db.batch(statements);

  return { checked: checks.length, alive, dead };
}
