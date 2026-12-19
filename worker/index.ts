import { MAX_BATCH_SIZE, ProjectRow, runCheckBatch } from './checker';
import { syncProjects } from './projects';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  CHECK_SECRET?: string;
  ADMIN_SECRET?: string;
}

function jsonResponse(data: unknown, status = 200, cacheSeconds = 0): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheSeconds > 0 ? `public, max-age=${cacheSeconds}` : 'no-store',
    },
  });
}

async function withEdgeCache(
  request: Request,
  ctx: ExecutionContext,
  ttlSeconds: number,
  producer: () => Promise<Response>
): Promise<Response> {
  const url = new URL(request.url);
  if (isLocalRequest(url)) {
    return producer();
  }

  const cache = (caches as unknown as { default?: Cache }).default;
  if (!cache) {
    return producer();
  }

  const cacheKey = new Request(url.toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const response = await producer();
  if (response.ok) {
    const toCache = new Response(response.body, response);
    toCache.headers.set('Cache-Control', `public, max-age=${ttlSeconds}`);
    ctx.waitUntil(cache.put(cacheKey, toCache.clone()));
    return toCache;
  }
  return response;
}

async function purgeApiCache(origin: string, ctx: ExecutionContext): Promise<void> {
  const cache = (caches as unknown as { default?: Cache }).default;
  if (!cache) return;
  const targets = [
    `${origin}/api/status`,
    `${origin}/api/history`,
    `${origin}/api/overview?days=1`,
    `${origin}/api/overview?days=7`,
    `${origin}/api/overview?days=30`,
    `${origin}/api/incidents?page=1`,
  ];
  ctx.waitUntil(Promise.all(targets.map((u) => cache.delete(new Request(u, { method: 'GET' })))));
}

async function getStatusPayload(db: D1Database, manualCheckEnabled: boolean) {
  const { results } = await db
    .prepare(
      `SELECT id, name, url, category, description, is_alive, status_code, latency_ms, error_message, last_checked_at
       FROM projects
       ORDER BY
         CASE WHEN is_alive = 0 THEN 0 WHEN is_alive IS NULL THEN 1 ELSE 2 END,
         name ASC`
    )
    .all<ProjectRow>();

  const projects = results ?? [];
  const total = projects.length;
  const alive = projects.filter((p) => p.is_alive === 1).length;
  const dead = projects.filter((p) => p.is_alive === 0).length;
  const pending = projects.filter((p) => p.is_alive === null).length;

  const latencies = projects
    .map((p) => p.latency_ms)
    .filter((ms): ms is number => typeof ms === 'number' && ms >= 0);
  const avgLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((sum, ms) => sum + ms, 0) / latencies.length)
      : null;

  const lastUpdated = projects
    .map((p) => p.last_checked_at)
    .filter((ts): ts is string => Boolean(ts))
    .sort()
    .at(-1) ?? null;

  return {
    projects,
    summary: {
      total,
      alive,
      dead,
      pending,
      avgLatencyMs,
      lastUpdated,
    },
    meta: {
      intervalMinutes: 5,
      batchSize: MAX_BATCH_SIZE,
      manualCheckEnabled,
    },
  };
}

function isLocalRequest(url: URL): boolean {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

function checkAdminAuth(request: Request, env: Env, url: URL): { ok: boolean; status?: number; error?: string } {
  if (isLocalRequest(url)) {
    return { ok: true };
  }
  const secret = env.ADMIN_SECRET || env.CHECK_SECRET;
  if (!secret) {
    return {
      ok: false,
      status: 403,
      error: 'Admin actions are disabled in production until ADMIN_SECRET is configured.',
    };
  }
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (token !== secret) {
    return { ok: false, status: 401, error: 'Unauthorized: invalid admin token.' };
  }
  return { ok: true };
}

function validateProjectInput(body: unknown): {
  ok: true;
  data: { name: string; url: string; category: string; description: string };
} | {
  ok: false;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid JSON body.' };
  }
  const record = body as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  const rawUrl = typeof record.url === 'string' ? record.url.trim() : '';
  const category =
    typeof record.category === 'string' && record.category.trim()
      ? record.category.trim()
      : 'Civic Tech';
  const description = typeof record.description === 'string' ? record.description.trim() : '';

  if (!name) return { ok: false, error: 'Project name is required.' };
  if (!rawUrl) return { ok: false, error: 'Project URL is required.' };

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'URL must be a valid http:// or https:// address.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'URL must use http:// or https://.' };
  }

  const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  const normalizedUrl = `${parsed.protocol}//${parsed.hostname.toLowerCase()}${cleanPath}`;

  return {
    ok: true,
    data: { name, url: normalizedUrl, category, description },
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true });
    }

    if (url.pathname === '/api/status' && request.method === 'GET') {
      return withEdgeCache(request, ctx, 300, async () => {
        const manualCheckEnabled = isLocalRequest(url);
        let payload = await getStatusPayload(env.DB, manualCheckEnabled);
        if (payload.projects.length === 0) {
          await syncProjects(env.DB);
          payload = await getStatusPayload(env.DB, manualCheckEnabled);
        }
        return jsonResponse(payload);
      });
    }

    if (url.pathname === '/api/admin/verify' && request.method === 'POST') {
      const auth = checkAdminAuth(request, env, url);
      if (!auth.ok) {
        return jsonResponse({ error: auth.error }, auth.status);
      }
      return jsonResponse({ ok: true });
    }

    if (url.pathname === '/api/check-now' && request.method === 'POST') {
      const auth = checkAdminAuth(request, env, url);
      if (!auth.ok) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      await syncProjects(env.DB);
      const batchResult = await runCheckBatch(env.DB, MAX_BATCH_SIZE, fetch, false);
      const payload = await getStatusPayload(env.DB, isLocalRequest(url));
      await purgeApiCache(url.origin, ctx);
      return jsonResponse({ ...payload, batchResult });
    }

    if (url.pathname === '/api/admin/projects' && request.method === 'POST') {
      const auth = checkAdminAuth(request, env, url);
      if (!auth.ok) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      const body = await request.json().catch(() => null);
      const validated = validateProjectInput(body);
      if (!validated.ok) {
        return jsonResponse({ error: validated.error }, 400);
      }

      try {
        const result = await env.DB.prepare(
          `INSERT INTO projects (name, url, category, description)
           VALUES (?1, ?2, ?3, ?4)
           RETURNING id, name, url, category, description, is_alive, status_code, latency_ms, error_message, last_checked_at`
        )
          .bind(
            validated.data.name,
            validated.data.url,
            validated.data.category,
            validated.data.description
          )
          .first<ProjectRow>();

        await purgeApiCache(url.origin, ctx);
        return jsonResponse({ project: result }, 201);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to create project';
        const status = msg.includes('UNIQUE') ? 409 : 500;
        return jsonResponse(
          { error: status === 409 ? 'A project with this URL already exists.' : msg },
          status
        );
      }
    }

    const adminProjectMatch = url.pathname.match(/^\/api\/admin\/projects\/(\d+)$/);
    if (adminProjectMatch) {
      const auth = checkAdminAuth(request, env, url);
      if (!auth.ok) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      const projectId = Number(adminProjectMatch[1]);

      if (request.method === 'PUT') {
        const body = await request.json().catch(() => null);
        const validated = validateProjectInput(body);
        if (!validated.ok) {
          return jsonResponse({ error: validated.error }, 400);
        }

        try {
          const updated = await env.DB.prepare(
            `UPDATE projects
             SET name = ?1,
                 url = ?2,
                 category = ?3,
                 description = ?4,
                 updated_at = datetime('now')
             WHERE id = ?5
             RETURNING id, name, url, category, description, is_alive, status_code, latency_ms, error_message, last_checked_at`
          )
            .bind(
              validated.data.name,
              validated.data.url,
              validated.data.category,
              validated.data.description,
              projectId
            )
            .first<ProjectRow>();

          if (!updated) {
            return jsonResponse({ error: 'Project not found.' }, 404);
          }
          await purgeApiCache(url.origin, ctx);
          return jsonResponse({ project: updated });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to update project';
          const status = msg.includes('UNIQUE') ? 409 : 500;
          return jsonResponse(
            { error: status === 409 ? 'Another project already uses this URL.' : msg },
            status
          );
        }
      }

      if (request.method === 'DELETE') {
        const deleted = await env.DB.prepare(`DELETE FROM projects WHERE id = ?1`)
          .bind(projectId)
          .run();

        if (!deleted.meta.changes) {
          return jsonResponse({ error: 'Project not found.' }, 404);
        }
        await purgeApiCache(url.origin, ctx);
        return jsonResponse({ deletedId: projectId });
      }
    }

    if (url.pathname === '/api/overview' && request.method === 'GET') {
      return withEdgeCache(request, ctx, 600, async () => {
        const daysParam = Number(url.searchParams.get('days') || '30');
        const days = [1, 7, 30].includes(daysParam) ? daysParam : 30;
        const sinceModifier = `-${days} days`;

        const [
          { results: projects },
          { results: dailyTrends },
          { results: projectStats },
          { results: errorLogs },
        ] = await Promise.all([
          env.DB.prepare(
            `SELECT id, name, url, category, description, is_alive, status_code, latency_ms, error_message, last_checked_at
             FROM projects
             ORDER BY name ASC`
          ).all<ProjectRow>(),
          env.DB.prepare(
            `SELECT substr(checked_at, 1, 10) AS day,
                    COUNT(*) AS total,
                    SUM(CASE WHEN is_alive = 1 THEN 1 ELSE 0 END) AS alive,
                    SUM(CASE WHEN is_alive = 0 THEN 1 ELSE 0 END) AS dead,
                    ROUND(AVG(latency_ms)) AS avg_latency_ms
             FROM check_logs
             WHERE checked_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?1)
             GROUP BY day
             ORDER BY day ASC`
          )
            .bind(sinceModifier)
            .all<{ day: string; total: number; alive: number; dead: number; avg_latency_ms: number | null }>(),
          env.DB.prepare(
            `SELECT p.id, p.name, p.url, p.category, p.is_alive, p.status_code, p.latency_ms,
                    COUNT(l.id) AS total_checks,
                    SUM(CASE WHEN l.is_alive = 1 THEN 1 ELSE 0 END) AS alive_checks,
                    SUM(CASE WHEN l.is_alive = 0 THEN 1 ELSE 0 END) AS dead_checks,
                    ROUND(AVG(l.latency_ms)) AS avg_latency_ms,
                    MAX(l.latency_ms) AS peak_latency_ms
             FROM projects p
             LEFT JOIN check_logs l
               ON l.project_id = p.id AND l.checked_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?1)
             GROUP BY p.id, p.name, p.url, p.category, p.is_alive, p.status_code, p.latency_ms
             ORDER BY p.name ASC`
          )
            .bind(sinceModifier)
            .all(),
          env.DB.prepare(
            `SELECT status_code, error_message
             FROM check_logs
             WHERE is_alive = 0 AND checked_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?1)`
          )
            .bind(sinceModifier)
            .all<{ status_code: number | null; error_message: string | null }>(),
        ]);

        const causes = { botProtection: 0, timeout: 0, http5xx: 0, http4xx: 0, network: 0 };
        for (const row of errorLogs ?? []) {
          const msg = (row.error_message ?? '').toLowerCase();
          if (msg.includes('bot protection')) {
            causes.botProtection += 1;
          } else if (msg.includes('timeout')) {
            causes.timeout += 1;
          } else if (row.status_code && row.status_code >= 500) {
            causes.http5xx += 1;
          } else if (row.status_code && row.status_code >= 400) {
            causes.http4xx += 1;
          } else {
            causes.network += 1;
          }
        }

        return jsonResponse({
          days,
          projects: projects ?? [],
          dailyTrends: dailyTrends ?? [],
          projectStats: projectStats ?? [],
          incidentCauses: [
            {
              key: 'botProtection',
              label: 'Bot Protection / WAF Challenge',
              count: causes.botProtection,
              description: 'Site is online for browsers but blocks automated checks with a WAF or JS challenge.',
            },
            {
              key: 'timeout',
              label: 'Request Timed Out',
              count: causes.timeout,
              description: 'Endpoint did not respond within the 8-second health-check timeout.',
            },
            {
              key: 'http5xx',
              label: 'Server Error (HTTP 5xx)',
              count: causes.http5xx,
              description: 'Origin or Cloudflare edge returned a 500–599 server error.',
            },
            {
              key: 'http4xx',
              label: 'Client / Access Error (HTTP 4xx)',
              count: causes.http4xx,
              description: 'Endpoint returned a 400–499 status (Not Found, Forbidden, or blocked).',
            },
            {
              key: 'network',
              label: 'DNS / Network Failure',
              count: causes.network,
              description: 'Connection failed before an HTTP response could be received.',
            },
          ],
        });
      });
    }

    if (url.pathname === '/api/incidents' && request.method === 'GET') {
      return withEdgeCache(request, ctx, 600, async () => {
        const pageParam = Number(url.searchParams.get('page') || '1');
        const page = Number.isFinite(pageParam) && pageParam >= 1 ? Math.floor(pageParam) : 1;
        const pageSize = 50;
        const offset = (page - 1) * pageSize;

        const [{ results: incidents }, countRow] = await Promise.all([
          env.DB.prepare(
            `SELECT p.id AS project_id,
                    p.name AS project_name,
                    p.url AS project_url,
                    p.category AS project_category,
                    p.is_alive AS current_is_alive,
                    (SELECT status_code FROM check_logs WHERE project_id = p.id AND is_alive = 0 ORDER BY checked_at DESC, id DESC LIMIT 1) AS status_code,
                    (SELECT error_message FROM check_logs WHERE project_id = p.id AND is_alive = 0 ORDER BY checked_at DESC, id DESC LIMIT 1) AS error_message,
                    COUNT(*) AS occurrences,
                    MIN(l.checked_at) AS first_seen,
                    MAX(l.checked_at) AS last_seen,
                    ROUND(AVG(l.latency_ms)) AS avg_latency_ms
             FROM check_logs l
             JOIN projects p ON p.id = l.project_id
             WHERE l.is_alive = 0
             GROUP BY p.id, p.name, p.url, p.category, p.is_alive
             ORDER BY last_seen DESC
             LIMIT ?1 OFFSET ?2`
          )
            .bind(pageSize, offset)
            .all(),
          env.DB.prepare(
            `SELECT COUNT(DISTINCT project_id) AS total
             FROM check_logs
             WHERE is_alive = 0`
          ).first<{ total: number }>(),
        ]);

        const total = countRow?.total ?? 0;
        const totalPages = Math.max(1, Math.ceil(total / pageSize));

        return jsonResponse({
          incidents: incidents ?? [],
          pagination: {
            page,
            pageSize,
            total,
            totalPages,
          },
        });
      });
    }

    if (url.pathname === '/api/history' && request.method === 'GET') {
      return withEdgeCache(request, ctx, 600, async () => {
        const projectIdParam = url.searchParams.get('projectId');
        const projectId = projectIdParam ? Number(projectIdParam) : null;

        const logsQuery = projectId
          ? env.DB.prepare(
              `SELECT l.id, l.project_id, p.name AS project_name, p.url AS project_url,
                      l.is_alive, l.status_code, l.latency_ms, l.error_message, l.checked_at
               FROM check_logs l
               JOIN projects p ON p.id = l.project_id
               WHERE l.project_id = ?1
               ORDER BY l.checked_at DESC, l.id DESC
               LIMIT 100`
            ).bind(projectId)
          : env.DB.prepare(
              `SELECT l.id, l.project_id, p.name AS project_name, p.url AS project_url,
                      l.is_alive, l.status_code, l.latency_ms, l.error_message, l.checked_at
               FROM check_logs l
               JOIN projects p ON p.id = l.project_id
               ORDER BY l.checked_at DESC, l.id DESC
               LIMIT 100`
            );

        const [{ results: logs }, { results: projectStats }, { results: dailyHistory }] =
          await Promise.all([
            logsQuery.all(),
            env.DB.prepare(
              `SELECT p.id, p.name, p.url, p.category,
                      COUNT(l.id) AS total_checks,
                      SUM(CASE WHEN l.is_alive = 1 THEN 1 ELSE 0 END) AS alive_checks,
                      SUM(CASE WHEN l.is_alive = 0 THEN 1 ELSE 0 END) AS dead_checks,
                      ROUND(AVG(l.latency_ms)) AS avg_latency_ms
               FROM projects p
               LEFT JOIN check_logs l
                 ON l.project_id = p.id AND l.checked_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-3 days')
               GROUP BY p.id, p.name, p.url, p.category
               ORDER BY p.name ASC`
            ).all(),
            env.DB.prepare(
              `SELECT substr(checked_at, 1, 10) AS day,
                      COUNT(*) AS total,
                      SUM(CASE WHEN is_alive = 1 THEN 1 ELSE 0 END) AS alive,
                      SUM(CASE WHEN is_alive = 0 THEN 1 ELSE 0 END) AS dead,
                      ROUND(AVG(latency_ms)) AS avg_latency_ms
               FROM check_logs
               WHERE checked_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-14 days')
               GROUP BY day
               ORDER BY day DESC`
            ).all(),
          ]);

        return jsonResponse({
          logs: logs ?? [],
          projectStats: projectStats ?? [],
          dailyHistory: dailyHistory ?? [],
        });
      });
    }

    const historyMatch = url.pathname.match(/^\/api\/projects\/(\d+)\/history$/);
    if (historyMatch && request.method === 'GET') {
      const projectId = Number(historyMatch[1]);
      return withEdgeCache(request, ctx, 300, async () => {
        const [{ results: logs }, stats] = await Promise.all([
          env.DB.prepare(
            `SELECT id, is_alive, status_code, latency_ms, error_message, checked_at
             FROM check_logs
             WHERE project_id = ?1
             ORDER BY checked_at DESC, id DESC
             LIMIT 30`
          )
            .bind(projectId)
            .all(),
          env.DB.prepare(
            `SELECT COUNT(*) AS total_checks,
                    SUM(CASE WHEN is_alive = 1 THEN 1 ELSE 0 END) AS alive_checks,
                    SUM(CASE WHEN is_alive = 0 THEN 1 ELSE 0 END) AS dead_checks,
                    ROUND(AVG(latency_ms)) AS avg_latency_ms
             FROM check_logs
             WHERE project_id = ?1`
          )
            .bind(projectId)
            .first<{
              total_checks: number;
              alive_checks: number | null;
              dead_checks: number | null;
              avg_latency_ms: number | null;
            }>(),
        ]);

        return jsonResponse({ logs: logs ?? [], stats: stats ?? null });
      });
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        // Sync project list once per hour (minutes 0-4) to avoid unnecessary D1 writes
        const minute = new Date(controller.scheduledTime).getUTCMinutes();
        const isHourlyTick = minute < 5;
        if (isHourlyTick) {
          await syncProjects(env.DB);
        }
        await runCheckBatch(env.DB, MAX_BATCH_SIZE, fetch, true, isHourlyTick);
      })()
    );
  },
};
