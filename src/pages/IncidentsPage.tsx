import { useEffect, useState } from 'react';
import { Container, Eyebrow, Flag, SectionHeader } from '../components/ui';
import { cn } from '../lib/cn';

interface IncidentRow {
  id: number;
  project_id: number;
  project_name: string;
  project_url: string;
  project_category: string;
  status_code: number | null;
  latency_ms: number | null;
  error_message: string | null;
  checked_at: string;
}

interface IncidentsResponse {
  incidents: IncidentRow[];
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

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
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
      <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-16 max-md:py-7">
        <Container>
          <Eyebrow tone="red">Downtime Archive</Eyebrow>
          <h1 className="mt-3 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
            Incidents &amp; Downtime Log
          </h1>
          <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
            Permanent chronological archive of all failed checks, HTTP errors, and timeouts
            recorded across monitored BetterGov.ph projects, APIs, and BetterLGU portals.
          </p>
        </Container>
      </section>

      <section className="mt-16 max-md:mt-8">
        <Container>
          <SectionHeader
            title="Recorded Downtimes"
            meta={
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                {pagination && pagination.total > 0
                  ? `Showing ${startRank}–${endRank} of ${pagination.total} incidents · 50 per page`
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
                {incidents.map((item, idx) => (
                  <article key={item.id} className="py-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                          #{startRank + idx} · {item.project_category}
                        </div>
                        <div className="mt-0.5 font-serif-ed text-base font-semibold text-ed-ink">
                          {item.project_name}
                        </div>
                      </div>
                      <Flag tone="red">Dead</Flag>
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
                      {item.error_message ?? `HTTP ${item.status_code ?? 'Error'}`}
                    </div>

                    <div className="font-mono-ed text-[11px] tabular-nums text-ed-ink-3">
                      {formatTimestamp(item.checked_at)} · HTTP {item.status_code ?? '—'} ·{' '}
                      {item.latency_ms != null ? `${item.latency_ms} ms` : '—'}
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto border-y border-ed-ink">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                      <th className="px-4 py-3.5">#</th>
                      <th className="px-4 py-3.5">Checked At</th>
                      <th className="px-4 py-3.5">Project</th>
                      <th className="px-4 py-3.5">Category</th>
                      <th className="px-4 py-3.5">URL</th>
                      <th className="px-4 py-3.5 text-right">HTTP</th>
                      <th className="px-4 py-3.5 text-right">Latency</th>
                      <th className="px-4 py-3.5 text-right">Cause</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ed-rule bg-white">
                    {incidents.map((item, idx) => (
                      <tr key={item.id} className="transition-colors hover:bg-ed-paper-2/60">
                        <td className="px-4 py-3.5 align-middle font-mono-ed text-xs tabular-nums text-ed-ink-3">
                          {startRank + idx}
                        </td>
                        <td className="px-4 py-3.5 align-middle font-mono-ed text-xs tabular-nums text-ed-ink-3 whitespace-nowrap">
                          {formatTimestamp(item.checked_at)}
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
                        <td className="px-4 py-3.5 align-middle text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                          {item.status_code ?? '—'}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right font-mono-ed text-xs tabular-nums text-ed-ink-2 whitespace-nowrap">
                          {item.latency_ms != null ? `${item.latency_ms} ms` : '—'}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right font-mono-ed text-xs text-ed-red-ink">
                          {item.error_message ?? `HTTP ${item.status_code ?? 'Error'}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Square-Cornered Pagination (design.md Section 7) */}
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
