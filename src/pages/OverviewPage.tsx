import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  HelpCircle,
  ServerCrash,
} from 'lucide-react';
import { type RoutePath } from '../components/Chrome';
import { Container, Eyebrow, Flag, SectionHeader } from '../components/ui';
import { cn } from '../lib/cn';

interface DailyTrend {
  day: string;
  total: number;
  alive: number;
  dead: number;
  avg_latency_ms: number | null;
}

interface ProjectStat {
  id: number;
  name: string;
  url: string;
  category: string;
  is_alive: number | null;
  status_code: number | null;
  latency_ms: number | null;
  total_checks: number;
  alive_checks: number | null;
  dead_checks: number | null;
  avg_latency_ms: number | null;
  peak_latency_ms: number | null;
}

interface IncidentCause {
  key: string;
  label: string;
  count: number;
  description: string;
}

interface OverviewResponse {
  days: number;
  projects: ProjectStat[];
  dailyTrends: DailyTrend[];
  projectStats: ProjectStat[];
  incidentCauses: IncidentCause[];
}

function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

function HelpTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((p) => !p)}
        aria-label={text}
        className="text-ed-ink-4 hover:text-ed-navy cursor-pointer"
      >
        <HelpCircle size={13} aria-hidden="true" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-30 mb-2 w-56 -translate-x-1/2 border border-ed-ink bg-white p-2.5 font-sans-ed text-xs font-normal normal-case tracking-normal text-ed-ink shadow-md"
        >
          {text}
        </span>
      )}
    </span>
  );
}

function OutcomesBarChart({ trends }: { trends: DailyTrend[] }) {
  const width = 560;
  const height = 210;
  const padL = 36;
  const padR = 12;
  const padT = 14;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxTotal = Math.max(1, ...trends.map((t) => t.total));
  const barGap = 4;
  const barW = trends.length > 0 ? Math.max(6, (plotW - barGap * (trends.length - 1)) / trends.length) : 16;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Check outcomes over time">
      {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
        const y = padT + plotH * (1 - ratio);
        const val = Math.round(maxTotal * ratio);
        return (
          <g key={ratio}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#dbe3ef"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-ed-ink-3 font-mono-ed text-[10px]"
            >
              {val}
            </text>
          </g>
        );
      })}

      {trends.map((t, idx) => {
        const x = padL + idx * (barW + barGap);
        const totalH = (t.total / maxTotal) * plotH;
        const aliveH = (t.alive / maxTotal) * plotH;
        const deadH = Math.max(0, totalH - aliveH);
        const aliveY = padT + plotH - aliveH;
        const deadY = aliveY - deadH;

        return (
          <g key={t.day}>
            <rect x={x} y={aliveY} width={barW} height={aliveH} fill="#006939">
              <title>{`${t.day}: ${t.alive} alive, ${t.dead} dead`}</title>
            </rect>
            {deadH > 0 && (
              <rect x={x} y={deadY} width={barW} height={deadH} fill="#c8102e">
                <title>{`${t.day}: ${t.dead} failed`}</title>
              </rect>
            )}
            {(idx === 0 || idx === trends.length - 1 || idx === Math.floor(trends.length / 2)) && (
              <text
                x={x + barW / 2}
                y={height - 6}
                textAnchor="middle"
                className="fill-ed-ink-3 font-mono-ed text-[10px]"
              >
                {t.day.slice(5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function LatencyAreaChart({ trends }: { trends: DailyTrend[] }) {
  const width = 560;
  const height = 210;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const valid = trends.map((t) => ({ day: t.day, ms: t.avg_latency_ms ?? 0 }));
  const maxMs = Math.max(200, ...valid.map((v) => v.ms));

  const points = valid.map((v, i) => {
    const x = valid.length <= 1 ? padL + plotW / 2 : padL + (i / (valid.length - 1)) * plotW;
    const y = padT + plotH * (1 - v.ms / maxMs);
    return { x, y, ...v };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${padT + plotH} L ${points[0].x.toFixed(1)} ${padT + plotH} Z`
      : '';

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Network response time trend">
      {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
        const y = padT + plotH * (1 - ratio);
        const val = Math.round(maxMs * ratio);
        return (
          <g key={ratio}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#dbe3ef"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-ed-ink-3 font-mono-ed text-[10px]"
            >
              {val}ms
            </text>
          </g>
        );
      })}

      {areaPath && <path d={areaPath} fill="#0b4fd9" fillOpacity="0.12" />}
      {linePath && <path d={linePath} fill="none" stroke="#0b4fd9" strokeWidth="2.2" />}

      {points.map((p, idx) => (
        <g key={p.day}>
          <circle cx={p.x} cy={p.y} r="3" fill="#0b4fd9">
            <title>{`${p.day}: ${p.ms} ms avg`}</title>
          </circle>
          {(idx === 0 || idx === points.length - 1 || idx === Math.floor(points.length / 2)) && (
            <text
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              className="fill-ed-ink-3 font-mono-ed text-[10px]"
            >
              {p.day.slice(5)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function OverviewPage({ onNavigate }: { onNavigate: (path: RoutePath) => void }) {
  const [days, setDays] = useState<1 | 7 | 30>(30);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [spotlightMode, setSpotlightMode] = useState<
    'worst' | 'best' | 'slowest' | 'most_checked'
  >('worst');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        const res = await fetch(`/api/overview?days=${days}`);
        if (!res.ok) return;
        const payload = (await res.json()) as OverviewResponse;
        if (!cancelled) setData(payload);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [days]);

  const metrics = useMemo(() => {
    const stats = data?.projectStats ?? [];
    const totalChecks = stats.reduce((s, p) => s + (p.total_checks || 0), 0);
    const totalAliveChecks = stats.reduce((s, p) => s + (p.alive_checks || 0), 0);
    const totalDeadChecks = stats.reduce((s, p) => s + (p.dead_checks || 0), 0);

    const availabilityPct =
      totalChecks > 0 ? ((totalAliveChecks / totalChecks) * 100).toFixed(2) : null;
    const downPct = totalChecks > 0 ? ((totalDeadChecks / totalChecks) * 100).toFixed(2) : null;

    const latencies = stats
      .map((p) => p.avg_latency_ms ?? p.latency_ms)
      .filter((v): v is number => typeof v === 'number' && v >= 0);
    const avgLatencyMs =
      latencies.length > 0
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : null;

    const peaks = stats
      .map((p) => p.peak_latency_ms ?? p.latency_ms)
      .filter((v): v is number => typeof v === 'number' && v >= 0);
    const peakLatencyMs = peaks.length > 0 ? Math.max(...peaks) : null;

    const currentlyDown = stats.filter((p) => p.is_alive === 0).length;

    // Category aggregation
    const catMap = new Map<
      string,
      {
        name: string;
        portals: number;
        aliveNow: number;
        downNow: number;
        totalChecks: number;
        aliveChecks: number;
        deadChecks: number;
        latencies: number[];
      }
    >();

    for (const p of stats) {
      const cat = p.category || 'Civic Tech';
      const row = catMap.get(cat) ?? {
        name: cat,
        portals: 0,
        aliveNow: 0,
        downNow: 0,
        totalChecks: 0,
        aliveChecks: 0,
        deadChecks: 0,
        latencies: [],
      };
      row.portals += 1;
      if (p.is_alive === 1) row.aliveNow += 1;
      if (p.is_alive === 0) row.downNow += 1;
      row.totalChecks += p.total_checks || 0;
      row.aliveChecks += p.alive_checks || 0;
      row.deadChecks += p.dead_checks || 0;
      const lat = p.avg_latency_ms ?? p.latency_ms;
      if (typeof lat === 'number') row.latencies.push(lat);
      catMap.set(cat, row);
    }

    const categories = Array.from(catMap.values())
      .map((c) => {
        const avail =
          c.totalChecks > 0
            ? (c.aliveChecks / c.totalChecks) * 100
            : c.portals > 0
              ? (c.aliveNow / c.portals) * 100
              : 100;
        const avgMs =
          c.latencies.length > 0
            ? Math.round(c.latencies.reduce((a, b) => a + b, 0) / c.latencies.length)
            : null;
        return {
          ...c,
          availPct: avail,
          downPct: Math.max(0, 100 - avail),
          avgMs,
        };
      })
      .sort((a, b) => a.availPct - b.availPct || b.portals - a.portals);

    const worstCategory = categories[0] ?? null;

    // Spotlights (filtered by selectedCategory if set)
    const scopedStats = selectedCategory
      ? stats.filter((p) => p.category === selectedCategory)
      : stats;

    const withAvail = scopedStats.map((p) => {
      const avail =
        p.total_checks > 0
          ? ((p.alive_checks || 0) / p.total_checks) * 100
          : p.is_alive === 1
            ? 100
            : 0;
      return { ...p, availPct: avail, effectiveMs: p.avg_latency_ms ?? p.latency_ms ?? 0 };
    });

    let spotlightList = [...withAvail];
    if (spotlightMode === 'worst') {
      spotlightList.sort((a, b) => a.availPct - b.availPct || b.effectiveMs - a.effectiveMs);
    } else if (spotlightMode === 'best') {
      spotlightList.sort((a, b) => b.availPct - a.availPct || a.effectiveMs - b.effectiveMs);
    } else if (spotlightMode === 'slowest') {
      spotlightList.sort((a, b) => b.effectiveMs - a.effectiveMs);
    } else {
      spotlightList.sort((a, b) => b.total_checks - a.total_checks);
    }

    const totalIncidents = (data?.incidentCauses ?? []).reduce((s, c) => s + c.count, 0);

    return {
      portalsCount: stats.length,
      availabilityPct,
      downPct,
      avgLatencyMs,
      peakLatencyMs,
      totalChecks,
      totalDeadChecks,
      currentlyDown,
      categories,
      worstCategory,
      spotlights: spotlightList.slice(0, 10),
      totalIncidents,
    };
  }, [data, selectedCategory, spotlightMode]);

  return (
    <>
      {/* Hero Banner (Flat ed-navy-2, time-window controls) */}
      <section className="bg-ed-navy-2 text-white py-12 max-md:py-7">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow tone="onDark">Data Aggregation &amp; Insights</Eyebrow>
              <h1 className="mt-2 font-serif-ed font-bold text-[clamp(30px,4.5vw,48px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
                Performance &amp; Reliability Dashboard
              </h1>
              <p className="mt-3 max-w-2xl font-sans-ed text-base leading-relaxed text-white/85 max-md:text-sm">
                Category comparisons, best &amp; worst performing BetterGov.ph portals and APIs, and
                latency trends across the selected reporting window.
              </p>
            </div>

            <div
              className="flex items-stretch bg-white/10 p-1"
              role="group"
              aria-label="Reporting window"
            >
              {([
                { value: 1, label: '24 Hours' },
                { value: 7, label: '7 Days' },
                { value: 30, label: '30 Days' },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDays(opt.value)}
                  className={cn(
                    'px-3.5 py-2 font-mono-ed text-[11px] uppercase tracking-[0.1em] cursor-pointer transition-colors',
                    days === opt.value
                      ? 'bg-white text-ed-navy font-semibold'
                      : 'text-white/85 hover:bg-white/15'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </Container>
      </section>

      <Container className="mt-8 space-y-12 max-md:space-y-8">
        {/* 1. 4-Column KPI Summary Cards */}
        <section aria-label="Key performance indicators">
          <div className="grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
            {/* Card 1: Network Availability */}
            <article className="flex flex-col justify-between border border-ed-rule bg-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                    Network Availability
                    <HelpTip text="Percentage of all checks that returned HTTP 200-399 across the selected window." />
                  </span>
                  <Activity size={16} className="text-ed-navy" aria-hidden="true" />
                </div>
                <div className="mt-3 font-mono-ed text-3xl font-bold tabular-nums text-ed-ink">
                  {metrics.availabilityPct != null ? `${metrics.availabilityPct}%` : '—'}
                </div>
                <p className="mt-1 font-sans-ed text-xs text-ed-ink-3">
                  Across {metrics.portalsCount} monitored portals &amp; APIs
                </p>
              </div>
              <div className="mt-4 border-t border-ed-rule pt-2.5 font-mono-ed text-[11px] tabular-nums text-ed-ink-3">
                Checks: {metrics.totalChecks} ·{' '}
                <span className={metrics.totalDeadChecks > 0 ? 'text-ed-red font-medium' : ''}>
                  Down: {metrics.downPct != null ? `${metrics.downPct}%` : '0.00%'}
                </span>
              </div>
            </article>

            {/* Card 2: Weighted Avg Latency */}
            <article className="flex flex-col justify-between border border-ed-rule bg-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                    Avg Response Time
                    <HelpTip text="Mean HTTP response latency across all monitored endpoints." />
                  </span>
                  <Clock size={16} className="text-ed-navy" aria-hidden="true" />
                </div>
                <div className="mt-3 font-mono-ed text-3xl font-bold tabular-nums text-ed-ink">
                  {metrics.avgLatencyMs != null ? `${metrics.avgLatencyMs} ms` : '—'}
                </div>
                <p className="mt-1 font-sans-ed text-xs text-ed-ink-3">
                  {days === 1 ? '24h' : `${days}d`} reporting window
                </p>
              </div>
              <div className="mt-4 border-t border-ed-rule pt-2.5 font-mono-ed text-[11px] tabular-nums text-ed-ink-3">
                Peak recorded:{' '}
                {metrics.peakLatencyMs != null ? `${metrics.peakLatencyMs.toLocaleString()} ms` : '—'}
              </div>
            </article>

            {/* Card 3: Failed Checks & Outages */}
            <article className="flex flex-col justify-between border border-ed-rule bg-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                    Failed Checks
                    <HelpTip text="Total failed HTTP checks or timeouts recorded in D1 during this window." />
                  </span>
                  <ServerCrash size={16} className="text-ed-ink-3" aria-hidden="true" />
                </div>
                <div className="mt-3 font-mono-ed text-3xl font-bold tabular-nums text-ed-ink">
                  {metrics.totalDeadChecks}
                </div>
                <p className="mt-1 font-sans-ed text-xs text-ed-ink-3">
                  {metrics.currentlyDown} currently unreachable
                </p>
              </div>
              <div className="mt-4 border-t border-ed-rule pt-2.5 font-mono-ed text-[11px] text-ed-ink-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/history')}
                  className="inline-flex items-center gap-1 text-ed-navy hover:text-ed-red cursor-pointer"
                >
                  <span>Inspect check logs</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </button>
              </div>
            </article>

            {/* Card 4: Worst Category (Exception Highlight Card) */}
            <article
              className={cn(
                'flex flex-col justify-between border p-5',
                metrics.worstCategory && metrics.worstCategory.availPct < 99.5
                  ? 'border-ed-red bg-ed-red/5'
                  : 'border-ed-rule bg-white'
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em]',
                      metrics.worstCategory && metrics.worstCategory.availPct < 99.5
                        ? 'text-ed-red-ink'
                        : 'text-ed-ink-3'
                    )}
                  >
                    Lowest Availability
                  </span>
                  <AlertTriangle
                    size={16}
                    className={
                      metrics.worstCategory && metrics.worstCategory.availPct < 99.5
                        ? 'text-ed-red'
                        : 'text-ed-ink-3'
                    }
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-3 font-serif-ed text-xl font-bold text-ed-ink truncate">
                  {metrics.worstCategory ? metrics.worstCategory.name : '—'}
                </div>
                <p className="mt-1 font-mono-ed text-xs tabular-nums text-ed-ink-2">
                  {metrics.worstCategory
                    ? `${metrics.worstCategory.availPct.toFixed(2)}% availability (${metrics.worstCategory.downPct.toFixed(2)}% down)`
                    : 'No category data'}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-ed-rule pt-2.5 font-mono-ed text-[11px] text-ed-ink-3">
                <span>{metrics.worstCategory ? `${metrics.worstCategory.portals} portals` : '—'}</span>
                {metrics.worstCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(metrics.worstCategory!.name)}
                    className="inline-flex items-center gap-1 font-semibold text-ed-navy hover:text-ed-red cursor-pointer"
                  >
                    <span>Filter</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
          </div>
        </section>

        {/* 2. Temporal Trends (2-Column SVG Charts) */}
        <section aria-label="Temporal trends">
          <div className="grid grid-cols-2 gap-6 max-lg:grid-cols-1">
            <div className="border border-ed-rule bg-white p-6">
              <SectionHeader
                title="Check Outcomes Over Time"
                meta={
                  <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                    Daily · {days === 1 ? '24h' : `${days}d`}
                  </span>
                }
              />
              {loading ? (
                <div className="py-16 text-center font-mono-ed text-xs text-ed-ink-3">
                  Loading chart...
                </div>
              ) : (data?.dailyTrends.length ?? 0) === 0 ? (
                <div className="py-16 text-center font-mono-ed text-xs text-ed-ink-3">
                  No daily check logs yet.
                </div>
              ) : (
                <OutcomesBarChart trends={data!.dailyTrends} />
              )}
            </div>

            <div className="border border-ed-rule bg-white p-6">
              <SectionHeader
                title="Network Response Time"
                meta={
                  <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                    Daily avg (ms)
                  </span>
                }
              />
              {loading ? (
                <div className="py-16 text-center font-mono-ed text-xs text-ed-ink-3">
                  Loading chart...
                </div>
              ) : (data?.dailyTrends.length ?? 0) === 0 ? (
                <div className="py-16 text-center font-mono-ed text-xs text-ed-ink-3">
                  No daily latency logs yet.
                </div>
              ) : (
                <LatencyAreaChart trends={data!.dailyTrends} />
              )}
            </div>
          </div>
        </section>

        {/* 3. Category Performance Split (2:3) */}
        <section aria-label="Category performance">
          <SectionHeader
            title="Category Performance"
            meta={
              <div className="flex flex-wrap items-center gap-3 font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                <span>{metrics.categories.length} categories · click a row to filter spotlights</span>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="border-b border-ed-navy text-ed-navy hover:border-ed-red hover:text-ed-red cursor-pointer"
                  >
                    Clear filter
                  </button>
                )}
              </div>
            }
          />

          <div className="grid grid-cols-[2fr_3fr] items-stretch gap-6 max-lg:grid-cols-1">
            {/* Left: Horizontal Availability Bars */}
            <div className="flex flex-col justify-between border border-ed-rule bg-white p-6">
              <Eyebrow>Availability by Category (Worst to Best)</Eyebrow>
              <div className="mt-4 space-y-2.5">
                {metrics.categories.map((cat) => {
                  const isSelected = selectedCategory === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setSelectedCategory(isSelected ? null : cat.name)}
                      className={cn(
                        'block w-full text-left cursor-pointer p-2 transition-colors',
                        isSelected ? 'bg-ed-navy-tint' : 'hover:bg-ed-paper-2'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-sans-ed font-medium text-ed-ink truncate">
                          {cat.name}
                        </span>
                        <span className="font-mono-ed tabular-nums text-ed-ink-2">
                          {cat.availPct.toFixed(2)}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 bg-ed-paper-3">
                        <div
                          className={cn(
                            'h-full transition-all',
                            cat.availPct < 95
                              ? 'bg-ed-red'
                              : cat.availPct < 99.5
                                ? 'bg-warning-500'
                                : 'bg-ed-navy'
                          )}
                          style={{ width: `${Math.max(4, cat.availPct)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Category Comparison Table */}
            <div className="overflow-x-auto border border-ed-rule bg-white">
              <table className="h-full w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Portals</th>
                    <th className="px-4 py-3 text-right">Count</th>
                    <th className="px-4 py-3 text-right">Avail %</th>
                    <th className="px-4 py-3 text-right">Down %</th>
                    <th className="px-4 py-3 text-right">Avg ms</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ed-rule">
                  {metrics.categories.map((cat) => {
                    const isSelected = selectedCategory === cat.name;
                    return (
                      <tr
                        key={cat.name}
                        onClick={() => setSelectedCategory(isSelected ? null : cat.name)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          isSelected ? 'bg-ed-navy-tint' : 'hover:bg-ed-paper-2/60'
                        )}
                      >
                        <td className="px-4 py-3 font-sans-ed text-sm font-medium text-ed-ink">
                          {cat.name}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                          {cat.portals}
                        </td>
                        <td
                          className={cn(
                            'px-4 py-3 text-right font-mono-ed text-xs tabular-nums',
                            cat.downNow > 0 ? 'text-ed-red-ink font-semibold' : 'text-ed-ink-3'
                          )}
                        >
                          {cat.downNow}
                        </td>
                        <td
                          className={cn(
                            'px-4 py-3 text-right font-mono-ed text-xs font-medium tabular-nums',
                            cat.availPct < 95 ? 'text-ed-red' : 'text-success-700'
                          )}
                        >
                          {cat.availPct.toFixed(2)}%
                        </td>
                        <td
                          className={cn(
                            'px-4 py-3 text-right font-mono-ed text-xs tabular-nums',
                            cat.downPct > 0 ? 'text-ed-red-ink' : 'text-ed-ink-3'
                          )}
                        >
                          {cat.downPct.toFixed(2)}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                          {cat.avgMs != null ? `${cat.avgMs} ms` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-ed-ink bg-ed-paper-2 font-mono-ed text-xs font-semibold tabular-nums text-ed-ink">
                    <td className="px-4 py-3 uppercase tracking-[0.12em]">Total / Overall</td>
                    <td className="px-4 py-3 text-right">{metrics.portalsCount}</td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right',
                        metrics.currentlyDown > 0 ? 'text-ed-red-ink' : 'text-ed-ink-3'
                      )}
                    >
                      {metrics.currentlyDown}
                    </td>
                    <td className="px-4 py-3 text-right text-success-700">
                      {metrics.availabilityPct != null ? `${metrics.availabilityPct}%` : '—'}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right',
                        metrics.totalDeadChecks > 0 ? 'text-ed-red-ink' : 'text-ed-ink-3'
                      )}
                    >
                      {metrics.downPct != null ? `${metrics.downPct}%` : '0.00%'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {metrics.avgLatencyMs != null ? `${metrics.avgLatencyMs} ms` : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </section>

        {/* 4. Monitor Spotlights (5x2 #1-#10 Card Grid) */}
        <section aria-label="Monitor spotlights">
          <SectionHeader
            title={selectedCategory ? `Spotlights: ${selectedCategory}` : 'Monitor Spotlights'}
            meta={
              <div
                className="flex flex-nowrap items-stretch border border-ed-ink max-w-full overflow-x-auto"
                role="group"
                aria-label="Spotlight sorting"
              >
                {([
                  { key: 'worst', label: 'Worst Performing' },
                  { key: 'best', label: 'Best Performing' },
                  { key: 'slowest', label: 'Slowest Latency' },
                  { key: 'most_checked', label: 'Most Checked' },
                ] as const).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSpotlightMode(tab.key)}
                    className={cn(
                      'whitespace-nowrap shrink-0 px-3 py-1.5 font-mono-ed text-[10px] uppercase tracking-[0.12em] cursor-pointer transition-colors',
                      spotlightMode === tab.key
                        ? 'bg-ed-navy text-white'
                        : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            }
          />

          <div className="grid grid-cols-5 gap-4 max-xl:grid-cols-3 max-md:grid-cols-2 max-sm:grid-cols-1">
            {metrics.spotlights.map((item, idx) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col justify-between border border-ed-rule bg-white p-4 text-ed-ink no-underline transition-colors hover:border-ed-ink"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                    <span>#{idx + 1}</span>
                    <Flag tone={item.category === 'Public API' ? 'navy' : 'default'}>
                      {item.category === 'Public API' ? 'API' : 'Site'}
                    </Flag>
                  </div>
                  <h3 className="mt-2.5 font-serif-ed text-base font-semibold leading-snug text-ed-ink line-clamp-2">
                    {item.name}
                  </h3>
                  <p className="mt-1 font-mono-ed text-[11px] text-ed-ink-3 truncate">
                    {stripProtocol(item.url)}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-ed-rule pt-2.5 font-mono-ed text-xs tabular-nums">
                  <span
                    className={cn(
                      'font-semibold',
                      item.availPct < 95 ? 'text-ed-red' : 'text-success-700'
                    )}
                  >
                    {item.availPct.toFixed(2)}%
                  </span>
                  <span className="text-ed-ink-3">{item.effectiveMs} ms</span>
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* 5. Top Incident Causes */}
        <section aria-label="Incident causes">
          <div className="border border-ed-rule bg-white p-6">
            <SectionHeader
              title="Top Incident Causes"
              meta={
                <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                  {metrics.totalIncidents} failed checks in window
                </span>
              }
            />

            <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1">
              {(data?.incidentCauses ?? []).map((cause) => {
                const pct =
                  metrics.totalIncidents > 0
                    ? Math.round((cause.count / metrics.totalIncidents) * 100)
                    : 0;
                return (
                  <div key={cause.key}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-serif-ed font-semibold text-ed-ink">
                        {cause.label}
                      </span>
                      <span className="font-mono-ed text-xs tabular-nums text-ed-ink-2">
                        {cause.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 bg-ed-paper-3">
                      <div
                        className="h-full bg-ed-navy transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                      {cause.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </Container>
    </>
  );
}
