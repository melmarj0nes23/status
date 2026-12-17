import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List, Search } from 'lucide-react';
import { Footer, Masthead, type RoutePath } from './components/Chrome';
import { ArrowLink, Container, Eyebrow, Flag, Notice, SectionHeader } from './components/ui';
import { cn } from './lib/cn';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { AdminPage } from './pages/AdminPage';
import { HistoryPage } from './pages/HistoryPage';

interface ProjectStatus {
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

interface StatusResponse {
  projects: ProjectStatus[];
  summary: {
    total: number;
    alive: number;
    dead: number;
    pending: number;
    avgLatencyMs: number | null;
    lastUpdated: string | null;
  };
  meta: {
    intervalMinutes: number;
    batchSize: number;
    manualCheckEnabled?: boolean;
  };
}

function parseRoute(pathname: string): RoutePath {
  const clean = pathname.replace(/\/+$/, '') || '/overview';
  if (clean === '/projects') return '/projects';
  if (clean === '/apis') return '/apis';
  if (clean === '/history') return '/history';
  if (clean === '/architecture') return '/architecture';
  if (clean === '/admin') return '/admin';
  return '/overview';
}

const ROUTE_SEO: Record<RoutePath, { title: string; description: string }> = {
  '/overview': {
    title: 'Project Status — BETTERGOV.PH',
    description:
      'Live availability overview and response-time summary for BetterGov.ph civic technology projects.',
  },
  '/projects': {
    title: 'Projects Directory — BETTERGOV.PH Project Status',
    description:
      'Search and filter all monitored BetterGov.ph civic tech projects, HTTP codes, and live latency.',
  },
  '/apis': {
    title: 'Public APIs — BETTERGOV.PH Project Status',
    description:
      'Live uptime, HTTP status, and response times for BetterGov.ph public REST APIs.',
  },
  '/history': {
    title: 'Historical Data — BETTERGOV.PH Project Status',
    description:
      '30-day uptime percentages, average latency, and chronological health-check logs for BetterGov.ph projects.',
  },
  '/architecture': {
    title: 'Schedule & Architecture — BETTERGOV.PH Project Status',
    description:
      'Free-tier Cloudflare Workers, Cron Triggers, and D1 architecture powering the BetterGov.ph status monitor.',
  },
  '/admin': {
    title: 'Admin Console — BETTERGOV.PH Project Status',
    description:
      'Manage BetterGov.ph monitored projects and trigger manual health checks.',
  },
};

function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not yet checked';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function StatusFlag({ isAlive }: { isAlive: number | null }) {
  if (isAlive === 1) return <Flag tone="success">Alive</Flag>;
  if (isAlive === 0) return <Flag tone="red">Dead</Flag>;
  return <Flag tone="default">Pending</Flag>;
}

export function App() {
  const [currentPath, setCurrentPath] = useState<RoutePath>(() =>
    parseRoute(window.location.pathname)
  );
  const [data, setData] = useState<StatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'alive' | 'dead'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const navigate = useCallback((path: RoutePath) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/') {
      window.history.replaceState({}, '', '/overview');
    }
    const onPopState = () => {
      setCurrentPath(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const seo = ROUTE_SEO[currentPath];
    document.title = seo.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', seo.description);
    }
  }, [currentPath]);

  const fetchStatus = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/status');
      if (!res.ok) throw new Error(`Failed to load status (${res.status})`);
      const payload = (await res.json()) as StatusResponse;
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load project status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const handleCheckNow = async () => {
    try {
      setChecking(true);
      setError(null);
      const res = await fetch('/api/check-now', { method: 'POST' });
      const body = (await res.json()) as StatusResponse & { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? `Health check failed (${res.status})`);
      }
      setData(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run health check');
    } finally {
      setChecking(false);
    }
  };

  const filteredProjects = useMemo(() => {
    const items = data?.projects ?? [];
    const normalizedQuery = query.trim().toLowerCase();
    const isApiTab = currentPath === '/apis';

    return items.filter((project) => {
      const isApiItem = project.category === 'Public API';
      if (isApiTab && !isApiItem) return false;
      if (!isApiTab && isApiItem) return false;
      if (filter === 'alive' && project.is_alive !== 1) return false;
      if (filter === 'dead' && project.is_alive !== 0) return false;
      if (!normalizedQuery) return true;
      return (
        project.name.toLowerCase().includes(normalizedQuery) ||
        project.url.toLowerCase().includes(normalizedQuery) ||
        project.category.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [currentPath, data, filter, query]);

  const deadProjects = useMemo(
    () => (data?.projects ?? []).filter((p) => p.is_alive === 0),
    [data]
  );

  const overviewStats = useMemo(() => {
    const items = data?.projects ?? [];
    const categoryMap = new Map<string, { total: number; alive: number }>();

    for (const item of items) {
      const cat = item.category || 'Civic Tech';
      const entry = categoryMap.get(cat) ?? { total: 0, alive: 0 };
      entry.total += 1;
      if (item.is_alive === 1) entry.alive += 1;
      categoryMap.set(cat, entry);
    }

    const categories = Array.from(categoryMap.entries())
      .map(([name, counts]) => ({
        name,
        total: counts.total,
        alive: counts.alive,
        pct: counts.total > 0 ? Math.round((counts.alive / counts.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

    const withLatency = items.filter(
      (p): p is ProjectStatus & { latency_ms: number } =>
        typeof p.latency_ms === 'number' && p.is_alive === 1
    );
    const fastest = [...withLatency].sort((a, b) => a.latency_ms - b.latency_ms).slice(0, 5);
    const slowest = [...withLatency].sort((a, b) => b.latency_ms - a.latency_ms).slice(0, 5);

    const apiItems = items.filter((p) => p.category === 'Public API');
    const projectItems = items.filter((p) => p.category !== 'Public API');

    return {
      categories,
      fastest,
      slowest,
      apiAlive: apiItems.filter((p) => p.is_alive === 1).length,
      apiTotal: apiItems.length,
      projectAlive: projectItems.filter((p) => p.is_alive === 1).length,
      projectTotal: projectItems.length,
    };
  }, [data]);

  const summary = data?.summary;

  return (
    <div className="min-h-svh flex flex-col bg-white font-sans-ed text-ed-ink antialiased">
      <Masthead
        currentPath={currentPath}
        onNavigate={navigate}
        onCheckNow={handleCheckNow}
        isChecking={checking}
        showCheckNow={Boolean(data?.meta.manualCheckEnabled)}
      />

      <main className="grow">
        {currentPath === '/overview' && (
          <>
            {/* Hero Masthead (flat ed-navy-2, zero gradients) */}
            <section className="bg-ed-navy-2 text-white py-16 max-md:py-7">
              <Container>
                <Eyebrow tone="onDark">Service Availability</Eyebrow>
                <h1 className="mt-3 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
                  BetterGov.ph Project Status
                </h1>
                <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-white/85 max-md:text-[15px] max-md:leading-snug">
                  Automated availability and response-time checks for civic technology projects
                  listed on{' '}
                  <a
                    href="https://about.bettergov.ph/projects/"
                    className="text-white underline underline-offset-2 hover:text-white/80"
                  >
                    about.bettergov.ph/projects
                  </a>
                  .
                </p>

                <dl className="mt-10 grid grid-cols-4 divide-x divide-white/15 border-y border-white/30 max-md:mt-6 max-md:grid-cols-2 max-md:gap-x-4 max-md:divide-x-0">
                  <div className="py-5 pr-6 max-md:border-b max-md:border-white/15 max-md:py-4 max-md:pr-0">
                    <dt className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-white/70">
                      Total Projects
                    </dt>
                    <dd className="mt-1 font-serif-ed text-[36px] font-bold leading-none tabular-nums max-md:text-[26px]">
                      {summary ? summary.total : '—'}
                    </dd>
                  </div>
                  <div className="py-5 px-6 max-md:border-b max-md:border-white/15 max-md:px-0 max-md:py-4">
                    <dt className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-white/70">
                      Alive
                    </dt>
                    <dd className="mt-1 font-serif-ed text-[36px] font-bold leading-none tabular-nums max-md:text-[26px]">
                      {summary ? summary.alive : '—'}
                    </dd>
                  </div>
                  <div className="py-5 px-6 max-md:px-0 max-md:py-4">
                    <dt className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-white/70">
                      Dead / Unreachable
                    </dt>
                    <dd className="mt-1 font-serif-ed text-[36px] font-bold leading-none tabular-nums max-md:text-[26px]">
                      {summary ? summary.dead : '—'}
                    </dd>
                  </div>
                  <div className="py-5 pl-6 max-md:pl-0 max-md:py-4">
                    <dt className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-white/70">
                      Avg Latency
                    </dt>
                    <dd className="mt-1 font-serif-ed text-[36px] font-bold leading-none tabular-nums max-md:text-[26px]">
                      {summary?.avgLatencyMs != null ? `${summary.avgLatencyMs} ms` : '—'}
                    </dd>
                  </div>
                </dl>
              </Container>
            </section>

            {/* Current Incidents / Quick Links */}
            <section className="mt-16 max-md:mt-8">
              <Container>
                <SectionHeader
                  title="Current Health Summary"
                  meta={
                    <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                      Last updated: {formatTimestamp(summary?.lastUpdated ?? null)}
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

                {deadProjects.length > 0 ? (
                  <div className="mb-8 border border-ed-red bg-white p-6">
                    <Eyebrow tone="red">Attention Needed</Eyebrow>
                    <h3 className="mt-2 font-serif-ed text-xl font-semibold text-ed-ink">
                      {deadProjects.length} project{deadProjects.length > 1 ? 's' : ''} currently
                      unreachable
                    </h3>
                    <ul className="mt-4 divide-y divide-ed-rule border-t border-ed-rule">
                      {deadProjects.map((p) => (
                        <li
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                        >
                          <div>
                            <span className="font-serif-ed font-semibold text-ed-ink">{p.name}</span>
                            <span className="ml-2 font-mono-ed text-xs text-ed-ink-3">
                              {stripProtocol(p.url)}
                            </span>
                          </div>
                          <span className="font-mono-ed text-xs text-ed-red-ink">
                            {p.error_message ?? `HTTP ${p.status_code ?? 'Error'}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <Notice
                    eyebrow="System Status"
                    title={
                      summary && summary.alive > 0
                        ? 'All checked BetterGov.ph projects are responding'
                        : 'Waiting for initial check data'
                    }
                    className="mb-8"
                  >
                    <p>
                      Projects are checked automatically every {data?.meta.intervalMinutes ?? 15}{' '}
                      minutes. Browse the full directory or inspect 30-day historical logs below.
                    </p>
                  </Notice>
                )}

                {/* Category Breakdown (TransparencyStrip pattern from design.md) */}
                {overviewStats.categories.length > 0 && (
                  <div className="mb-12 border-y border-ed-navy bg-ed-paper-2 p-8 max-md:p-5">
                    <div className="grid grid-cols-[1fr_1.5fr] gap-12 max-lg:grid-cols-1 max-lg:gap-6">
                      <div>
                        <Eyebrow tone="navy">Coverage Breakdown</Eyebrow>
                        <h3 className="mt-2 font-serif-ed text-[28px] font-bold leading-tight text-ed-ink max-md:text-[22px]">
                          {overviewStats.projectAlive}/{overviewStats.projectTotal} Projects ·{' '}
                          {overviewStats.apiAlive}/{overviewStats.apiTotal} APIs
                        </h3>
                        <p className="mt-3 font-sans-ed text-sm leading-relaxed text-ed-ink-2">
                          Availability grouped by category across every BetterGov.ph portal,
                          transparency tool, and public REST API endpoint.
                        </p>
                      </div>

                      <div className="divide-y divide-ed-rule border-y border-ed-navy bg-white px-5">
                        {overviewStats.categories.map((cat) => (
                          <div
                            key={cat.name}
                            className="grid grid-cols-[minmax(120px,160px)_1fr_56px_44px] items-center gap-4 py-3 max-sm:grid-cols-[1fr_auto] max-sm:gap-2"
                          >
                            <span className="font-sans-ed text-sm font-medium text-ed-ink truncate">
                              {cat.name}
                            </span>
                            <div className="h-2 bg-ed-paper-3 max-sm:hidden" aria-hidden="true">
                              <div
                                className="h-full bg-ed-navy transition-all"
                                style={{ width: `${cat.pct}%` }}
                              />
                            </div>
                            <span className="text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                              {cat.alive}/{cat.total}
                            </span>
                            <span className="text-right font-mono-ed text-xs tabular-nums text-ed-ink-3 max-sm:hidden">
                              {cat.pct}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Response Time Highlights (Fastest vs Slowest) */}
                {overviewStats.fastest.length > 0 && (
                  <div className="mb-12 grid grid-cols-2 gap-6 max-md:grid-cols-1">
                    <div className="border border-ed-rule bg-white p-6">
                      <Eyebrow tone="navy">Performance</Eyebrow>
                      <h3 className="mt-1.5 font-serif-ed text-xl font-semibold text-ed-ink">
                        Fastest Responding
                      </h3>
                      <ul className="mt-4 divide-y divide-ed-rule border-t border-ed-rule">
                        {overviewStats.fastest.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-sm"
                          >
                            <div className="min-w-0">
                              <div className="font-serif-ed font-semibold text-ed-ink truncate">
                                {item.name}
                              </div>
                              <div className="font-mono-ed text-[11px] text-ed-ink-3 truncate">
                                {stripProtocol(item.url)}
                              </div>
                            </div>
                            <span className="font-mono-ed text-xs font-medium tabular-nums text-success-700 whitespace-nowrap">
                              {item.latency_ms} ms
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="border border-ed-rule bg-white p-6">
                      <Eyebrow>Latency Watch</Eyebrow>
                      <h3 className="mt-1.5 font-serif-ed text-xl font-semibold text-ed-ink">
                        Slowest Responding
                      </h3>
                      <ul className="mt-4 divide-y divide-ed-rule border-t border-ed-rule">
                        {overviewStats.slowest.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-sm"
                          >
                            <div className="min-w-0">
                              <div className="font-serif-ed font-semibold text-ed-ink truncate">
                                {item.name}
                              </div>
                              <div className="font-mono-ed text-[11px] text-ed-ink-3 truncate">
                                {stripProtocol(item.url)}
                              </div>
                            </div>
                            <span className="font-mono-ed text-xs font-medium tabular-nums text-ed-ink-2 whitespace-nowrap">
                              {item.latency_ms} ms
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-6 max-lg:grid-cols-2 max-sm:grid-cols-1">
                  <div className="border border-ed-rule bg-white p-6">
                    <Eyebrow>Directory</Eyebrow>
                    <h3 className="mt-2 font-serif-ed text-xl font-semibold text-ed-ink">
                      Projects ({overviewStats.projectTotal})
                    </h3>
                    <p className="mt-2 font-sans-ed text-sm text-ed-ink-2">
                      Search, filter by alive/dead status, and inspect live HTTP codes and latency.
                    </p>
                    <div className="mt-4">
                      <a
                        href="/projects"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('/projects');
                        }}
                        className="inline-flex items-center gap-2 border-b border-ed-navy pb-0.5 font-sans-ed text-sm font-medium text-ed-navy no-underline hover:border-ed-red hover:text-ed-red"
                      >
                        Open /projects →
                      </a>
                    </div>
                  </div>

                  <div className="border border-ed-rule bg-white p-6">
                    <Eyebrow>Endpoints</Eyebrow>
                    <h3 className="mt-2 font-serif-ed text-xl font-semibold text-ed-ink">
                      Public APIs ({overviewStats.apiTotal})
                    </h3>
                    <p className="mt-2 font-sans-ed text-sm text-ed-ink-2">
                      Monitor BetterGov.ph REST APIs for budget, statistics, dynasties, and audits.
                    </p>
                    <div className="mt-4">
                      <a
                        href="/apis"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('/apis');
                        }}
                        className="inline-flex items-center gap-2 border-b border-ed-navy pb-0.5 font-sans-ed text-sm font-medium text-ed-navy no-underline hover:border-ed-red hover:text-ed-red"
                      >
                        Open /apis →
                      </a>
                    </div>
                  </div>

                  <div className="border border-ed-rule bg-white p-6">
                    <Eyebrow>Logs</Eyebrow>
                    <h3 className="mt-2 font-serif-ed text-xl font-semibold text-ed-ink">
                      Historical Data
                    </h3>
                    <p className="mt-2 font-sans-ed text-sm text-ed-ink-2">
                      View 30-day uptime percentages, average response times, and check logs.
                    </p>
                    <div className="mt-4">
                      <a
                        href="/history"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('/history');
                        }}
                        className="inline-flex items-center gap-2 border-b border-ed-navy pb-0.5 font-sans-ed text-sm font-medium text-ed-navy no-underline hover:border-ed-red hover:text-ed-red"
                      >
                        Open /history →
                      </a>
                    </div>
                  </div>

                  <div className="border border-ed-rule bg-white p-6">
                    <Eyebrow>Infrastructure</Eyebrow>
                    <h3 className="mt-2 font-serif-ed text-xl font-semibold text-ed-ink">
                      Architecture
                    </h3>
                    <p className="mt-2 font-sans-ed text-sm text-ed-ink-2">
                      Review the $0/month Cloudflare Workers, Cron Triggers, and D1 setup.
                    </p>
                    <div className="mt-4">
                      <a
                        href="/architecture"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('/architecture');
                        }}
                        className="inline-flex items-center gap-2 border-b border-ed-navy pb-0.5 font-sans-ed text-sm font-medium text-ed-navy no-underline hover:border-ed-red hover:text-ed-red"
                      >
                        Open /architecture →
                      </a>
                    </div>
                  </div>
                </div>
              </Container>
            </section>
          </>
        )}

        {(currentPath === '/projects' || currentPath === '/apis') && (
          <>
            <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-16 max-md:py-7">
              <Container>
                <Eyebrow tone="navy">
                  {currentPath === '/apis' ? 'Endpoints' : 'Directory'}
                </Eyebrow>
                <h1 className="mt-3 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
                  {currentPath === '/apis' ? 'Public APIs' : 'Projects Directory'}
                </h1>
                <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
                  {currentPath === '/apis' ? (
                    'Live availability and response times for BetterGov.ph public REST APIs.'
                  ) : (
                    <>
                      Live status of all BetterGov.ph civic tech projects discovered from{' '}
                      <a
                        href="https://about.bettergov.ph/projects/"
                        className="text-ed-navy underline underline-offset-2 hover:text-ed-red"
                      >
                        about.bettergov.ph/projects
                      </a>
                      .
                    </>
                  )}
                </p>
              </Container>
            </section>

            <section className="mt-16 max-md:mt-8">
              <Container>
                <SectionHeader
                  title={currentPath === '/apis' ? 'Monitored APIs' : 'Monitored Projects'}
                  meta={
                    <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                      Every {data?.meta.intervalMinutes ?? 15} min · Last updated:{' '}
                      {formatTimestamp(summary?.lastUpdated ?? null)}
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

                {/* Controls Row */}
                <div className="mb-6 grid grid-cols-[1fr_auto] gap-4 max-lg:grid-cols-1">
                  <div className="relative">
                    <Search
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ed-ink-3"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Try: audits.bettergov.ph"
                      aria-label="Filter projects"
                      className="h-11 w-full border border-ed-ink bg-white pl-10 pr-4 font-sans-ed text-sm text-ed-ink placeholder:italic placeholder:text-ed-ink-4 focus:border-ed-navy"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-stretch border border-ed-ink" role="group" aria-label="Status filter">
                      {(['all', 'alive', 'dead'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setFilter(tab)}
                          className={cn(
                            'h-11 px-4 max-md:h-10 max-md:px-3 font-mono-ed text-[11px] uppercase tracking-[0.12em] cursor-pointer transition-colors',
                            filter === tab
                              ? 'bg-ed-navy text-white'
                              : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                          )}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-stretch border border-ed-ink" role="group" aria-label="View mode">
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        aria-label="List view"
                        className={cn(
                          'inline-flex h-11 w-11 max-md:h-10 max-md:w-10 items-center justify-center cursor-pointer transition-colors',
                          viewMode === 'list'
                            ? 'bg-ed-ink text-white'
                            : 'bg-white text-ed-ink-2 hover:bg-ed-paper-2'
                        )}
                      >
                        <List size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Grid view"
                        className={cn(
                          'inline-flex h-11 w-11 max-md:h-10 max-md:w-10 items-center justify-center cursor-pointer transition-colors',
                          viewMode === 'grid'
                            ? 'bg-ed-ink text-white'
                            : 'bg-white text-ed-ink-2 hover:bg-ed-paper-2'
                        )}
                      >
                        <LayoutGrid size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Loading / Empty / Results */}
                {loading ? (
                  <div className="border border-ed-rule bg-ed-paper-2 py-16 text-center font-mono-ed text-xs uppercase tracking-[0.14em] text-ed-ink-3">
                    Loading project status...
                  </div>
                ) : filteredProjects.length === 0 ? (
                  <div className="border border-dashed border-ed-rule py-20 text-center">
                    <p className="font-serif-ed text-lg font-semibold text-ed-ink">
                      No matching projects found
                    </p>
                    <p className="mt-1 font-sans-ed text-sm text-ed-ink-3">
                      Try clearing your search query or switching the status filter.
                    </p>
                  </div>
                ) : viewMode === 'list' ? (
                  <>
                    {/* Mobile Stacked List */}
                    <div className="md:hidden divide-y divide-ed-rule border-y border-ed-ink bg-white">
                      {filteredProjects.map((project) => (
                        <article key={project.id} className="py-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-serif-ed text-base font-semibold text-ed-ink">
                                {project.name}
                              </div>
                              <div className="mt-0.5 font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                                {project.category}
                              </div>
                            </div>
                            <StatusFlag isAlive={project.is_alive} />
                          </div>

                          <div className="font-mono-ed text-xs">
                            <a
                              href={project.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-ed-navy underline underline-offset-2 hover:text-ed-red break-all"
                            >
                              {stripProtocol(project.url)}
                            </a>
                            {project.error_message && (
                              <div className="mt-1 text-[11px] text-ed-red-ink">
                                {project.error_message}
                              </div>
                            )}
                          </div>

                          <dl className="grid grid-cols-3 gap-2 pt-1 font-mono-ed text-[11px] tabular-nums text-ed-ink-3">
                            <div>
                              <dt className="text-[10px] uppercase tracking-[0.12em]">HTTP</dt>
                              <dd className="text-ed-ink">{project.status_code ?? '—'}</dd>
                            </div>
                            <div>
                              <dt className="text-[10px] uppercase tracking-[0.12em]">Latency</dt>
                              <dd className="text-ed-ink">
                                {project.latency_ms != null ? `${project.latency_ms} ms` : '—'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[10px] uppercase tracking-[0.12em]">Checked</dt>
                              <dd className="text-ed-ink truncate">
                                {formatTimestamp(project.last_checked_at)}
                              </dd>
                            </div>
                          </dl>
                        </article>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto border-y border-ed-ink">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                            <th className="px-4 py-3.5">Project</th>
                            <th className="px-4 py-3.5">URL</th>
                            <th className="px-4 py-3.5 text-center">Status</th>
                            <th className="px-4 py-3.5 text-right">HTTP</th>
                            <th className="px-4 py-3.5 text-right">Latency</th>
                            <th className="px-4 py-3.5 text-right">Last Checked</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ed-rule bg-white">
                          {filteredProjects.map((project) => (
                            <tr key={project.id} className="transition-colors hover:bg-ed-paper-2/60">
                              <td className="px-4 py-4 align-middle">
                                <div className="font-serif-ed text-base font-semibold text-ed-ink">
                                  {project.name}
                                </div>
                                <div className="mt-0.5 font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                                  {project.category}
                                </div>
                              </td>
                              <td className="px-4 py-4 align-middle font-mono-ed text-xs">
                                <a
                                  href={project.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-ed-navy underline underline-offset-2 hover:text-ed-red break-all"
                                >
                                  {stripProtocol(project.url)}
                                </a>
                                {project.error_message && (
                                  <div className="mt-1 text-[11px] text-ed-red-ink">
                                    {project.error_message}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-4 align-middle text-center">
                                <StatusFlag isAlive={project.is_alive} />
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                {project.status_code ?? '—'}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-mono-ed text-xs tabular-nums text-ed-ink-2 whitespace-nowrap">
                                {project.latency_ms != null ? `${project.latency_ms} ms` : '—'}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-mono-ed text-xs tabular-nums text-ed-ink-3 whitespace-nowrap">
                                {formatTimestamp(project.last_checked_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-2 max-sm:grid-cols-1">
                    {filteredProjects.map((project) => (
                      <article
                        key={project.id}
                        className="flex flex-col justify-between border border-ed-rule bg-white p-7 transition-colors hover:border-ed-ink"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <Eyebrow>{project.category}</Eyebrow>
                            <StatusFlag isAlive={project.is_alive} />
                          </div>
                          <h3 className="mt-3 font-serif-ed text-xl font-semibold leading-snug text-ed-ink">
                            {project.name}
                          </h3>
                          <p className="mt-2 font-sans-ed text-sm leading-relaxed text-ed-ink-2">
                            {project.description || `Monitored endpoint at ${stripProtocol(project.url)}`}
                          </p>
                          {project.error_message && (
                            <p className="mt-2 font-mono-ed text-xs text-ed-red-ink">
                              {project.error_message}
                            </p>
                          )}
                        </div>

                        <div className="mt-6 border-t border-ed-rule pt-4">
                          <dl className="grid grid-cols-2 gap-2 font-mono-ed text-xs tabular-nums text-ed-ink-3">
                            <div>
                              <dt className="text-[10px] uppercase tracking-[0.12em]">HTTP</dt>
                              <dd className="mt-0.5 text-ed-ink">{project.status_code ?? '—'}</dd>
                            </div>
                            <div>
                              <dt className="text-[10px] uppercase tracking-[0.12em]">Latency</dt>
                              <dd className="mt-0.5 text-ed-ink">
                                {project.latency_ms != null ? `${project.latency_ms} ms` : '—'}
                              </dd>
                            </div>
                          </dl>
                          <div className="mt-4">
                            <ArrowLink href={project.url} external>
                              {stripProtocol(project.url)}
                            </ArrowLink>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </Container>
            </section>
          </>
        )}

        {currentPath === '/history' && <HistoryPage />}
        {currentPath === '/architecture' && <ArchitecturePage />}
        {currentPath === '/admin' && (
          <AdminPage
            projects={data?.projects ?? []}
            isLocalhost={Boolean(data?.meta.manualCheckEnabled)}
            onProjectsChanged={fetchStatus}
          />
        )}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default App;
