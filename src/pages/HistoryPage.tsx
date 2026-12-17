import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ProjectHistoryModal } from '../components/ProjectHistoryModal';
import { Container, Eyebrow, Flag, SectionHeader } from '../components/ui';
import { cn } from '../lib/cn';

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

export function HistoryPage() {
  const [projectStats, setProjectStats] = useState<ProjectStat[]>([]);
  const [dailyHistory, setDailyHistory] = useState<DailyHistoryRow[]>([]);
  const [dailyPage, setDailyPage] = useState(1);
  const [projectQuery, setProjectQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal popup state for selected project's historical checks
  const [modalProject, setModalProject] = useState<ProjectStat | null>(null);
  const closeModal = useCallback(() => setModalProject(null), []);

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

      <ProjectHistoryModal project={modalProject} onClose={closeModal} />
    </>
  );
}
