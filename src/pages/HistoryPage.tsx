import { useEffect, useState } from 'react';
import { Container, Eyebrow, Flag, SectionHeader } from '../components/ui';

interface HistoryLog {
  id: number;
  project_id: number;
  project_name: string;
  project_url: string;
  is_alive: number;
  status_code: number | null;
  latency_ms: number | null;
  error_message: string | null;
  checked_at: string;
}

interface ProjectStat {
  id: number;
  name: string;
  url: string;
  total_checks: number;
  alive_checks: number | null;
  avg_latency_ms: number | null;
}

function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function HistoryPage() {
  const [logs, setLogs] = useState<HistoryLog[]>([]);
  const [projectStats, setProjectStats] = useState<ProjectStat[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const query = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : '';
        const res = await fetch(`/api/history${query}`);
        if (!res.ok) throw new Error(`Failed to load history (${res.status})`);
        const data = (await res.json()) as { logs: HistoryLog[]; projectStats: ProjectStat[] };
        if (!cancelled) {
          setLogs(data.logs);
          setProjectStats(data.projectStats);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load historical data');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId]);

  return (
    <>
      {/* Light PageMasthead (design.md Section 7) */}
      <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-16 max-md:py-7">
        <Container>
          <Eyebrow tone="navy">Historical Data</Eyebrow>
          <h1 className="mt-3 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
            Uptime &amp; Check History
          </h1>
          <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
            Rolling 30-day availability records, HTTP response codes, and latency logs stored in
            Cloudflare D1.
          </p>
        </Container>
      </section>

      {/* Per-Project Uptime Summary */}
      <section className="mt-16 max-md:mt-8">
        <Container>
          <SectionHeader
            title="30-Day Uptime Summary"
            meta={
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                {projectStats.length} tracked projects
              </span>
            }
          />

          {error && (
            <div
              role="alert"
              className="mb-6 border-l-4 border-ed-red bg-ed-paper-2 p-4 font-sans-ed text-sm text-ed-red-ink"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="border border-ed-rule bg-ed-paper-2 py-12 text-center font-mono-ed text-xs uppercase tracking-[0.14em] text-ed-ink-3">
              Loading historical data...
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
              {projectStats.map((stat) => {
                const total = stat.total_checks || 0;
                const alive = stat.alive_checks || 0;
                const uptimePct = total > 0 ? ((alive / total) * 100).toFixed(1) : null;
                return (
                  <article
                    key={stat.id}
                    className="border border-ed-rule bg-white p-5 transition-colors hover:border-ed-ink"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-serif-ed text-base font-semibold text-ed-ink truncate">
                          {stat.name}
                        </h3>
                        <p className="mt-0.5 font-mono-ed text-[11px] text-ed-ink-3 truncate">
                          {stripProtocol(stat.url)}
                        </p>
                      </div>
                      {uptimePct !== null ? (
                        <Flag tone={Number(uptimePct) >= 95 ? 'success' : 'red'}>
                          {uptimePct}% up
                        </Flag>
                      ) : (
                        <Flag tone="default">No logs</Flag>
                      )}
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-ed-rule pt-3 font-mono-ed text-xs tabular-nums">
                      <div>
                        <dt className="text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                          Checks
                        </dt>
                        <dd className="mt-0.5 text-ed-ink">{total}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                          Avg Latency
                        </dt>
                        <dd className="mt-0.5 text-ed-ink">
                          {stat.avg_latency_ms != null ? `${stat.avg_latency_ms} ms` : '—'}
                        </dd>
                      </div>
                    </dl>
                  </article>
                );
              })}
            </div>
          )}
        </Container>
      </section>

      {/* Chronological Check Logs */}
      <section className="mt-16 max-md:mt-8">
        <Container>
          <SectionHeader
            title="Recent Check Logs"
            meta={
              <label className="inline-flex items-center gap-2 font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                <span>Filter:</span>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="h-9 border border-ed-rule-strong bg-white px-2.5 font-sans-ed text-xs text-ed-ink"
                >
                  <option value="">All Projects (Latest 100)</option>
                  {projectStats.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            }
          />

          {!loading && logs.length === 0 ? (
            <div className="border border-dashed border-ed-rule py-16 text-center">
              <p className="font-serif-ed text-lg font-semibold text-ed-ink">
                No check logs recorded yet
              </p>
              <p className="mt-1 font-sans-ed text-sm text-ed-ink-3">
                Historical entries appear here after health checks run.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile stacked logs */}
              <div className="md:hidden divide-y divide-ed-rule border-y border-ed-ink bg-white">
                {logs.map((log) => (
                  <article key={log.id} className="py-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-serif-ed text-base font-semibold text-ed-ink">
                        {log.project_name}
                      </div>
                      <Flag tone={log.is_alive === 1 ? 'success' : 'red'}>
                        {log.is_alive === 1 ? 'Alive' : 'Dead'}
                      </Flag>
                    </div>
                    <div className="font-mono-ed text-xs text-ed-ink-3">
                      {formatTimestamp(log.checked_at)} · HTTP {log.status_code ?? '—'} ·{' '}
                      {log.latency_ms != null ? `${log.latency_ms} ms` : '—'}
                    </div>
                    {log.error_message && (
                      <div className="font-mono-ed text-[11px] text-ed-red-ink">
                        {log.error_message}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto border-y border-ed-ink">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                      <th className="px-4 py-3.5">Checked At</th>
                      <th className="px-4 py-3.5">Project</th>
                      <th className="px-4 py-3.5 text-center">Status</th>
                      <th className="px-4 py-3.5 text-right">HTTP</th>
                      <th className="px-4 py-3.5 text-right">Latency</th>
                      <th className="px-4 py-3.5 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ed-rule bg-white">
                    {logs.map((log) => (
                      <tr key={log.id} className="transition-colors hover:bg-ed-paper-2/60">
                        <td className="px-4 py-3.5 align-middle font-mono-ed text-xs tabular-nums text-ed-ink-3 whitespace-nowrap">
                          {formatTimestamp(log.checked_at)}
                        </td>
                        <td className="px-4 py-3.5 align-middle">
                          <div className="font-serif-ed text-sm font-semibold text-ed-ink">
                            {log.project_name}
                          </div>
                          <div className="font-mono-ed text-[11px] text-ed-ink-3">
                            {stripProtocol(log.project_url)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-middle text-center">
                          <Flag tone={log.is_alive === 1 ? 'success' : 'red'}>
                            {log.is_alive === 1 ? 'Alive' : 'Dead'}
                          </Flag>
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                          {log.status_code ?? '—'}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right font-mono-ed text-xs tabular-nums text-ed-ink-2 whitespace-nowrap">
                          {log.latency_ms != null ? `${log.latency_ms} ms` : '—'}
                        </td>
                        <td
                          className={`px-4 py-3.5 align-middle text-right font-mono-ed text-xs ${
                            log.error_message ? 'text-ed-red-ink' : 'text-ed-ink-3'
                          }`}
                        >
                          {log.error_message ?? 'OK'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Container>
      </section>
    </>
  );
}
