import { useEffect, useState } from 'react';
import { Container, Eyebrow, Flag, SectionHeader } from '../components/ui';
import { cn } from '../lib/cn';

interface IncidentGroup {
  project_id: number;
  project_name: string;
  project_url: string;
  project_category: string;
  current_is_alive: number | null;
  day: string;
  status_code: number | null;
  error_message: string | null;
  occurrences: number;
  first_seen: string;
  last_seen: string;
  avg_latency_ms: number | null;
}

interface IncidentsResponse {
  incidents: IncidentGroup[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

function formatCause(errorMessage: string | null, statusCode: number | null): string {
  const raw = errorMessage ?? `HTTP ${statusCode ?? 'Error'}`;
  return raw.replace(/Bot Protection \((?:Vercel Challenge|Cloudflare WAF)\s*·\s*(HTTP \d+)\)/i, 'Bot Protection ($1)');
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function IncidentsPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<IncidentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/incidents?page=${page}`);
        if (!res.ok) throw new Error(`Failed to load incidents (${res.status})`);
        const payload = (await res.json()) as IncidentsResponse;
        if (!cancelled) setData(payload);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load incidents.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [page]);

  const pagination = data?.pagination;
  const incidents = data?.incidents ?? [];
  const startRank = pagination ? (pagination.page - 1) * pagination.pageSize + 1 : 1;
  const endRank = pagination ? startRank + incidents.length - 1 : 0;

  const pageNumbers = (() => {
    const totalPages = pagination?.totalPages ?? 1;
    const pages: number[] = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i += 1) pages.push(i);
    return pages;
  })();

  return (
    <>
      <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-8 max-md:py-5">
        <Container>
          <Eyebrow tone="red">Downtime Archive</Eyebrow>
          <h1 className="mt-2 font-serif-ed font-bold text-[clamp(24px,3vw,36px)] leading-tight tracking-[-0.02em] max-md:text-[22px]">
            Incidents &amp; Downtime Log
          </h1>
          <p className="mt-2 max-w-2xl font-sans-ed text-[15px] leading-relaxed text-ed-ink-2 max-md:text-sm">
            Grouped daily outage episodes across monitored BetterGov.ph projects, APIs, and
            BetterLGU portals—eliminating duplicate check noise.
          </p>
        </Container>
      </section>

      <section className="mt-8 max-md:mt-5">
        <Container>
          <SectionHeader
            title="Grouped Incidents"
            meta={
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                {pagination && pagination.total > 0
                  ? `Showing ${startRank}–${endRank} of ${pagination.total} incident groups · 50 per page`
                  : '0 recorded incidents'}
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
            <div className="border border-ed-rule bg-ed-paper-2 py-16 text-center font-mono-ed text-xs uppercase tracking-[0.14em] text-ed-ink-3">
              Loading incidents...
            </div>
          ) : incidents.length === 0 ? (
            <div className="border border-dashed border-ed-rule py-20 text-center">
              <p className="font-serif-ed text-lg font-semibold text-ed-ink">
                No downtime incidents recorded
              </p>
              <p className="mt-1 font-sans-ed text-sm text-ed-ink-3">
                All monitored endpoints have responded cleanly.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-ed-rule border-y border-ed-ink bg-white">
                {incidents.map((item, idx) => {
                  const isOngoing = item.current_is_alive === 0;
                  return (
                    <article
                      key={`${item.project_id}-${item.day}-${item.status_code ?? 'x'}-${idx}`}
                      className="py-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                            #{startRank + idx} · {item.project_category} · {item.occurrences}× failed
                          </div>
                          <div className="mt-0.5 font-serif-ed text-base font-semibold text-ed-ink">
                            {item.project_name}
                          </div>
                        </div>
                        <Flag tone={isOngoing ? 'red' : 'success'}>
                          {isOngoing ? 'Ongoing' : 'Resolved'}
                        </Flag>
                      </div>

                      <div className="font-mono-ed text-xs">
                        <a
                          href={item.project_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-ed-navy underline underline-offset-2 hover:text-ed-red break-all"
                        >
                          {stripProtocol(item.project_url)}
                        </a>
                      </div>

                      <div className="font-mono-ed text-xs text-ed-red-ink">
                        {formatCause(item.error_message, item.status_code)}
                      </div>

                      <div className="font-mono-ed text-[11px] tabular-nums text-ed-ink-3">
                        {formatTime(item.first_seen)}
                        {item.occurrences > 1 ? ` → ${formatTime(item.last_seen)}` : ''} · HTTP{' '}
                        {item.status_code ?? '—'}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto border-y border-ed-ink">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                      <th className="px-4 py-3.5">#</th>
                      <th className="px-4 py-3.5">Project</th>
                      <th className="px-4 py-3.5">Category</th>
                      <th className="px-4 py-3.5">URL</th>
                      <th className="px-4 py-3.5 text-center">State</th>
                      <th className="px-4 py-3.5 text-right">Hits</th>
                      <th className="px-4 py-3.5">Outage Period</th>
                      <th className="px-4 py-3.5 text-right">Cause</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ed-rule bg-white">
                    {incidents.map((item, idx) => {
                      const isOngoing = item.current_is_alive === 0;
                      return (
                        <tr
                          key={`${item.project_id}-${item.day}-${item.status_code ?? 'x'}-${idx}`}
                          className="transition-colors hover:bg-ed-paper-2/60"
                        >
                          <td className="px-4 py-3.5 align-middle font-mono-ed text-xs tabular-nums text-ed-ink-3">
                            {startRank + idx}
                          </td>
                          <td className="px-4 py-3.5 align-middle font-serif-ed text-sm font-semibold text-ed-ink">
                            {item.project_name}
                          </td>
                          <td className="px-4 py-3.5 align-middle font-mono-ed text-[11px] uppercase tracking-[0.12em] text-ed-ink-3 whitespace-nowrap">
                            {item.project_category}
                          </td>
                          <td className="px-4 py-3.5 align-middle font-mono-ed text-xs">
                            <a
                              href={item.project_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-ed-navy underline underline-offset-2 hover:text-ed-red break-all"
                            >
                              {stripProtocol(item.project_url)}
                            </a>
                          </td>
                          <td className="px-4 py-3.5 align-middle text-center">
                            <Flag tone={isOngoing ? 'red' : 'success'}>
                              {isOngoing ? 'Ongoing' : 'Resolved'}
                            </Flag>
                          </td>
                          <td className="px-4 py-3.5 align-middle text-right font-mono-ed text-xs font-semibold tabular-nums text-ed-ink">
                            {item.occurrences}×
                          </td>
                          <td className="px-4 py-3.5 align-middle font-mono-ed text-xs tabular-nums text-ed-ink-3 whitespace-nowrap">
                            {formatTime(item.first_seen)}
                            {item.occurrences > 1 ? ` – ${formatTime(item.last_seen)}` : ''}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-right font-mono-ed text-xs text-ed-red-ink">
                            {formatCause(item.error_message, item.status_code)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Square-Cornered Pagination */}
              {pagination && pagination.totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-8 flex flex-wrap items-center justify-between gap-4"
                >
                  <span className="font-mono-ed text-xs uppercase tracking-[0.12em] text-ed-ink-3">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="h-10 min-w-10 border border-ed-rule-strong bg-white px-3 font-mono-ed text-[12px] text-ed-ink hover:border-ed-navy hover:bg-ed-navy-tint cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>

                    {pageNumbers.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setPage(num);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        aria-current={num === page ? 'page' : undefined}
                        className={cn(
                          'h-10 min-w-10 border px-3 font-mono-ed text-[12px] cursor-pointer transition-colors',
                          num === page
                            ? 'border-ed-navy bg-ed-navy text-white'
                            : 'border-ed-rule-strong bg-white text-ed-ink hover:border-ed-navy hover:bg-ed-navy-tint'
                        )}
                      >
                        {num}
                      </button>
                    ))}

                    <button
                      type="button"
                      disabled={page >= pagination.totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(pagination.totalPages, p + 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="h-10 min-w-10 border border-ed-rule-strong bg-white px-3 font-mono-ed text-[12px] text-ed-ink hover:border-ed-navy hover:bg-ed-navy-tint cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </nav>
              )}
            </>
          )}
        </Container>
      </section>
    </>
  );
}
