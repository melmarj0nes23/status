import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Button, Container, Eyebrow, Flag, SectionHeader } from '../components/ui';
import { cn } from '../lib/cn';

interface ProjectCheckLog {
  id: number;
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
  category: string;
  total_checks: number;
  alive_checks: number | null;
  dead_checks: number | null;
  avg_latency_ms: number | null;
}

interface DailyHistoryRow {
  day: string;
  total: number;
  alive: number;
  dead: number;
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
  const [projectStats, setProjectStats] = useState<ProjectStat[]>([]);
  const [dailyHistory, setDailyHistory] = useState<DailyHistoryRow[]>([]);
  const [dailyPage, setDailyPage] = useState(1);
  const [projectQuery, setProjectQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal popup state for selected project's historical checks
  const [modalProject, setModalProject] = useState<ProjectStat | null>(null);
  const [modalLogs, setModalLogs] = useState<ProjectCheckLog[]>([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch('/api/history');
        if (!res.ok) throw new Error(`Failed to load history (${res.status})`);
        const data = (await res.json()) as {
          projectStats: ProjectStat[];
          dailyHistory: DailyHistoryRow[];
        };
        if (!cancelled) {
          setProjectStats(data.projectStats ?? []);
          setDailyHistory(data.dailyHistory ?? []);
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
  }, []);

  // Load project-specific logs and lock body scroll when modal is open
  useEffect(() => {
    if (!modalProject) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalProject(null);
    };
    window.addEventListener('keydown', onKeyDown);

    let cancelled = false;
    async function loadProjectLogs() {
      try {
        setModalLoading(true);
        setModalError(null);
        const res = await fetch(`/api/projects/${modalProject!.id}/history`);
        if (!res.ok) throw new Error(`Failed to load project logs (${res.status})`);
        const data = (await res.json()) as { logs: ProjectCheckLog[] };
        if (!cancelled) setModalLogs(data.logs ?? []);
      } catch (err) {
        if (!cancelled) {
          setModalError(err instanceof Error ? err.message : 'Could not load check logs.');
        }
      } finally {
        if (!cancelled) setModalLoading(false);
      }
    }
    void loadProjectLogs();

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalProject]);

  const filteredProjectStats = useMemo(() => {
    const q = projectQuery.trim().toLowerCase();
    return projectStats.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.url.toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [projectQuery, projectStats]);

  const dailyPageSize = 7;
  const dailyTotalPages = Math.max(1, Math.ceil(dailyHistory.length / dailyPageSize));
  const pagedDailyHistory = useMemo(() => {
    const start = (dailyPage - 1) * dailyPageSize;
    return dailyHistory.slice(start, start + dailyPageSize);
  }, [dailyHistory, dailyPage]);

  return (
    <>
      {/* Light PageMasthead (design.md Section 7) */}
      <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-16 max-md:py-7">
        <Container>
          <Eyebrow tone="navy">Historical Data</Eyebrow>
          <h1 className="mt-3 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
            Daily Timeline &amp; Reliability Ledger
          </h1>
          <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
            Day-by-day availability breakdown and per-project reliability records. Click any
            project in the ledger to inspect its individual check history.
          </p>
        </Container>
      </section>

      <Container className="mt-12 space-y-14 max-md:mt-8 max-md:space-y-10">
        {error && (
          <div
            role="alert"
            className="border-l-4 border-ed-red bg-ed-paper-2 p-4 font-sans-ed text-sm text-ed-red-ink"
          >
            {error}
          </div>
        )}

        {/* 1. Daily Historical Breakdown Table (7 days per page) */}
        <section aria-label="Daily historical summary">
          <SectionHeader
            title="Daily Availability Log"
            meta={
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                {dailyHistory.length > 0
                  ? `Showing ${(dailyPage - 1) * dailyPageSize + 1}–${(dailyPage - 1) * dailyPageSize + pagedDailyHistory.length} of ${dailyHistory.length} days · 7 per page`
                  : '0 recorded days'}
              </span>
            }
          />

          {loading ? (
            <div className="border border-ed-rule bg-ed-paper-2 py-12 text-center font-mono-ed text-xs uppercase tracking-[0.14em] text-ed-ink-3">
              Loading daily history...
            </div>
          ) : dailyHistory.length === 0 ? (
            <div className="border border-dashed border-ed-rule py-12 text-center font-sans-ed text-sm text-ed-ink-3">
              No daily history recorded yet.
            </div>
          ) : (
            <>
              {/* Mobile Daily Rows */}
              <div className="md:hidden divide-y divide-ed-rule border-y border-ed-ink bg-white">
                {pagedDailyHistory.map((row) => {
                  const pct = row.total > 0 ? ((row.alive / row.total) * 100).toFixed(2) : '0.00';
                  return (
                    <div key={row.day} className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-ed text-sm font-semibold text-ed-ink">
                          {row.day}
                        </span>
                        <Flag tone={Number(pct) >= 95 ? 'success' : 'red'}>{pct}% up</Flag>
                      </div>
                      <div className="h-2 bg-ed-paper-3">
                        <div
                          className={Number(pct) >= 95 ? 'h-full bg-success-700' : 'h-full bg-ed-red'}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="font-mono-ed text-[11px] tabular-nums text-ed-ink-3">
                        {row.alive} alive · {row.dead} dead · {row.total} total ·{' '}
                        {row.avg_latency_ms != null ? `${row.avg_latency_ms} ms avg` : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Daily Table */}
              <div className="hidden md:block overflow-x-auto border-y border-ed-ink">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                      <th className="px-4 py-3.5">Date</th>
                      <th className="px-4 py-3.5">Availability Bar</th>
                      <th className="px-4 py-3.5 text-right">Uptime %</th>
                      <th className="px-4 py-3.5 text-right">Healthy</th>
                      <th className="px-4 py-3.5 text-right">Failed</th>
                      <th className="px-4 py-3.5 text-right">Total Checks</th>
                      <th className="px-4 py-3.5 text-right">Avg Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ed-rule bg-white">
                    {pagedDailyHistory.map((row) => {
                      const pct = row.total > 0 ? (row.alive / row.total) * 100 : 0;
                      return (
                        <tr key={row.day} className="transition-colors hover:bg-ed-paper-2/60">
                          <td className="px-4 py-3.5 font-mono-ed text-xs font-semibold tabular-nums text-ed-ink whitespace-nowrap">
                            {row.day}
                          </td>
                          <td className="px-4 py-3.5 w-56">
                            <div className="h-2.5 w-full bg-ed-paper-3">
                              <div
                                className={pct >= 95 ? 'h-full bg-success-700' : 'h-full bg-ed-red'}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td
                            className={cn(
                              'px-4 py-3.5 text-right font-mono-ed text-xs font-semibold tabular-nums',
                              pct >= 95 ? 'text-success-700' : 'text-ed-red'
                            )}
                          >
                            {pct.toFixed(2)}%
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                            {row.alive}
                          </td>
                          <td
                            className={cn(
                              'px-4 py-3.5 text-right font-mono-ed text-xs tabular-nums',
                              row.dead > 0 ? 'text-ed-red-ink font-semibold' : 'text-ed-ink-3'
                            )}
                          >
                            {row.dead}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                            {row.total}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2 whitespace-nowrap">
                            {row.avg_latency_ms != null ? `${row.avg_latency_ms} ms` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {dailyTotalPages > 1 && (
                <nav
                  aria-label="Daily log pagination"
                  className="mt-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <span className="font-mono-ed text-xs uppercase tracking-[0.12em] text-ed-ink-3">
                    Page {dailyPage} of {dailyTotalPages}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={dailyPage <= 1}
                      onClick={() => setDailyPage((p) => Math.max(1, p - 1))}
                      className="h-9 min-w-9 border border-ed-rule-strong bg-white px-3 font-mono-ed text-[11px] text-ed-ink hover:border-ed-navy hover:bg-ed-navy-tint cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    {Array.from({ length: dailyTotalPages }, (_, i) => i + 1).map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setDailyPage(num)}
                        aria-current={num === dailyPage ? 'page' : undefined}
                        className={cn(
                          'h-9 min-w-9 border px-3 font-mono-ed text-[11px] cursor-pointer transition-colors',
                          num === dailyPage
                            ? 'border-ed-navy bg-ed-navy text-white'
                            : 'border-ed-rule-strong bg-white text-ed-ink hover:border-ed-navy hover:bg-ed-navy-tint'
                        )}
                      >
                        {num}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={dailyPage >= dailyTotalPages}
                      onClick={() => setDailyPage((p) => Math.min(dailyTotalPages, p + 1))}
                      className="h-9 min-w-9 border border-ed-rule-strong bg-white px-3 font-mono-ed text-[11px] text-ed-ink hover:border-ed-navy hover:bg-ed-navy-tint cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </nav>
              )}
            </>
          )}
        </section>

        {/* 2. Per-Project Reliability Ledger (click row -> modal popup) */}
        <section aria-label="Per-project historical scorecard">
          <SectionHeader
            title="Per-Project Reliability Ledger"
            meta={
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                {filteredProjectStats.length} entries · click any row to inspect check history
              </span>
            }
          />

          <div className="mb-4 relative max-w-md">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ed-ink-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={projectQuery}
              onChange={(e) => setProjectQuery(e.target.value)}
              placeholder="Filter ledger by project, domain, or category..."
              aria-label="Filter reliability ledger"
              className="h-10 w-full border border-ed-ink bg-white pl-9 pr-3 font-sans-ed text-sm text-ed-ink placeholder:italic placeholder:text-ed-ink-4"
            />
          </div>

          {/* Mobile Ledger Rows */}
          <div className="md:hidden divide-y divide-ed-rule border-y border-ed-ink bg-white">
            {filteredProjectStats.map((stat) => {
              const total = stat.total_checks || 0;
              const alive = stat.alive_checks || 0;
              const pct = total > 0 ? ((alive / total) * 100).toFixed(1) : null;
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => setModalProject(stat)}
                  className="block w-full py-3.5 text-left cursor-pointer hover:bg-ed-paper-2/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-serif-ed text-sm font-semibold text-ed-ink">
                        {stat.name}
                      </div>
                      <div className="font-mono-ed text-[11px] text-ed-ink-3 truncate">
                        {stat.category} · {stripProtocol(stat.url)}
                      </div>
                    </div>
                    {pct !== null ? (
                      <Flag tone={Number(pct) >= 95 ? 'success' : 'red'}>{pct}%</Flag>
                    ) : (
                      <Flag tone="default">No logs</Flag>
                    )}
                  </div>
                  <div className="mt-1.5 font-mono-ed text-[11px] tabular-nums text-ed-ink-3">
                    {total} checks · {stat.avg_latency_ms != null ? `${stat.avg_latency_ms} ms avg` : '—'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Ledger Table */}
          <div className="hidden md:block overflow-x-auto border-y border-ed-ink">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  <th className="px-4 py-3.5">Project</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">URL</th>
                  <th className="px-4 py-3.5 text-right">Checks</th>
                  <th className="px-4 py-3.5 text-right">Failed</th>
                  <th className="px-4 py-3.5 text-right">Uptime %</th>
                  <th className="px-4 py-3.5 text-right">Avg Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-rule bg-white">
                {filteredProjectStats.map((stat) => {
                  const total = stat.total_checks || 0;
                  const alive = stat.alive_checks || 0;
                  const dead = stat.dead_checks || 0;
                  const pct = total > 0 ? ((alive / total) * 100).toFixed(2) : null;

                  return (
                    <tr
                      key={stat.id}
                      onClick={() => setModalProject(stat)}
                      className="cursor-pointer transition-colors hover:bg-ed-navy-tint/60"
                    >
                      <td className="px-4 py-3 font-serif-ed text-sm font-semibold text-ed-ink">
                        {stat.name}
                      </td>
                      <td className="px-4 py-3 font-mono-ed text-[11px] uppercase tracking-[0.12em] text-ed-ink-3 whitespace-nowrap">
                        {stat.category}
                      </td>
                      <td className="px-4 py-3 font-mono-ed text-xs text-ed-navy">
                        {stripProtocol(stat.url)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                        {total}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono-ed text-xs tabular-nums',
                          dead > 0 ? 'text-ed-red-ink font-semibold' : 'text-ed-ink-3'
                        )}
                      >
                        {dead}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono-ed text-xs font-semibold tabular-nums',
                          pct === null
                            ? 'text-ed-ink-3'
                            : Number(pct) >= 95
                              ? 'text-success-700'
                              : 'text-ed-red'
                        )}
                      >
                        {pct !== null ? `${pct}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2 whitespace-nowrap">
                        {stat.avg_latency_ms != null ? `${stat.avg_latency_ms} ms` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </Container>

      {/* Project Historical Checks Modal Popup */}
      {modalProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-history-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ed-ink/65 p-4 max-md:p-2"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalProject(null);
          }}
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col border-2 border-ed-ink bg-white">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-ed-ink bg-ed-paper-2 p-6 max-md:p-4">
              <div className="min-w-0">
                <Eyebrow tone="navy">{modalProject.category}</Eyebrow>
                <h2
                  id="project-history-modal-title"
                  className="mt-1 font-serif-ed text-2xl font-bold text-ed-ink max-md:text-xl"
                >
                  {modalProject.name}
                </h2>
                <a
                  href={modalProject.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block font-mono-ed text-xs text-ed-navy underline underline-offset-2 hover:text-ed-red break-all"
                >
                  {stripProtocol(modalProject.url)}
                </a>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setModalProject(null)}
                aria-label="Close historical checks popup"
              >
                <X size={16} aria-hidden="true" />
                <span className="max-sm:sr-only">Close</span>
              </Button>
            </div>

            {/* Summary Bar */}
            <dl className="grid grid-cols-4 divide-x divide-ed-rule border-b border-ed-rule bg-white px-6 py-3 max-md:grid-cols-2 max-md:divide-x-0 max-md:gap-2 max-md:px-4">
              <div className="pr-4">
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Total Checks
                </dt>
                <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
                  {modalProject.total_checks}
                </dd>
              </div>
              <div className="px-4 max-md:px-0">
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Uptime
                </dt>
                <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
                  {modalProject.total_checks > 0
                    ? `${(((modalProject.alive_checks || 0) / modalProject.total_checks) * 100).toFixed(2)}%`
                    : '—'}
                </dd>
              </div>
              <div className="px-4 max-md:px-0">
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Failed
                </dt>
                <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
                  {modalProject.dead_checks ?? 0}
                </dd>
              </div>
              <div className="pl-4 max-md:pl-0">
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Avg Latency
                </dt>
                <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
                  {modalProject.avg_latency_ms != null ? `${modalProject.avg_latency_ms} ms` : '—'}
                </dd>
              </div>
            </dl>

            {/* Modal Body: Historical Checks */}
            <div className="flex-1 overflow-y-auto p-6 max-md:p-4">
              {modalLoading ? (
                <div className="py-12 text-center font-mono-ed text-xs uppercase tracking-[0.14em] text-ed-ink-3">
                  Loading check history...
                </div>
              ) : modalError ? (
                <div className="border-l-4 border-ed-red bg-ed-paper-2 p-4 text-sm text-ed-red-ink">
                  {modalError}
                </div>
              ) : modalLogs.length === 0 ? (
                <div className="border border-dashed border-ed-rule py-12 text-center font-sans-ed text-sm text-ed-ink-3">
                  No individual check logs recorded for this project yet.
                </div>
              ) : (
                <div className="overflow-x-auto border-y border-ed-ink">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                        <th className="px-3 py-2.5">Checked At</th>
                        <th className="px-3 py-2.5 text-center">Status</th>
                        <th className="px-3 py-2.5 text-right">HTTP</th>
                        <th className="px-3 py-2.5 text-right">Latency</th>
                        <th className="px-3 py-2.5 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ed-rule bg-white">
                      {modalLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-3 py-2.5 font-mono-ed text-xs tabular-nums text-ed-ink-3 whitespace-nowrap">
                            {formatTimestamp(log.checked_at)}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <Flag tone={log.is_alive === 1 ? 'success' : 'red'}>
                              {log.is_alive === 1 ? 'Alive' : 'Dead'}
                            </Flag>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                            {log.status_code ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2 whitespace-nowrap">
                            {log.latency_ms != null ? `${log.latency_ms} ms` : '—'}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono-ed text-xs ${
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
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
