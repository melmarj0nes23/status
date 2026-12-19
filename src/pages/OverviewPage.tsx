import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  Gauge,
  HelpCircle,
  Layers,
  ServerCrash,
  Zap,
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

function FleetRadialGauge({
  alive,
  dead,
  pending,
}: {
  alive: number;
  dead: number;
  pending: number;
}) {
  const total = Math.max(1, alive + dead + pending);
  const checked = alive + dead;
  const pct = checked > 0 ? Math.round((alive / checked) * 1000) / 10 : 0;

  const r = 56;
  const circ = 2 * Math.PI * r;
  const aliveLen = (alive / total) * circ;
  const deadLen = (dead / total) * circ;
  const pendingLen = Math.max(0, circ - aliveLen - deadLen);

  return (
    <div className="relative flex items-center justify-center w-40 h-40 shrink-0 mx-auto sm:mx-0">
      <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" role="img" aria-label={`Fleet availability ${pct}%`}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="#e2e8f0" strokeWidth="14" />
        {alive > 0 && (
          <circle
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke="#15803d"
            strokeWidth="14"
            strokeDasharray={`${aliveLen} ${circ - aliveLen}`}
            strokeDashoffset={0}
          />
        )}
        {dead > 0 && (
          <circle
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke="#dc2626"
            strokeWidth="14"
            strokeDasharray={`${deadLen} ${circ - deadLen}`}
            strokeDashoffset={-aliveLen}
          />
        )}
        {pending > 0 && (
          <circle
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="14"
            strokeDasharray={`${pendingLen} ${circ - pendingLen}`}
            strokeDashoffset={-(aliveLen + deadLen)}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono-ed text-2xl font-bold text-ed-ink">
          {checked > 0 ? `${pct}%` : '—'}
        </span>
        <span className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-4">
          Online
        </span>
      </div>
    </div>
  );
}

function OutcomesBarChart({ trends }: { trends: DailyTrend[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 560;
  const height = 220;
  const padL = 38;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxTotal = Math.max(1, ...trends.map((t) => t.total));
  const barGap = 5;
  const barW = trends.length > 0 ? Math.max(8, (plotW - barGap * (trends.length - 1)) / trends.length) : 18;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Check outcomes over time">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          const val = Math.round(maxTotal * ratio);
          return (
            <g key={ratio}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-ed-ink-4 font-mono-ed text-[10px]">
                {val}
              </text>
            </g>
          );
        })}

        {trends.map((t, idx) => {
          const x = padL + idx * (barW + barGap);
          const aliveH = (t.alive / maxTotal) * plotH;
          const deadH = (t.dead / maxTotal) * plotH;
          const aliveY = padT + plotH - aliveH;
          const deadY = aliveY - deadH;
          const isHovered = hoverIdx === idx;
          const labelStep = Math.max(1, Math.ceil(trends.length / 7));

          return (
            <g
              key={t.day}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              {isHovered && (
                <rect x={x - 2} y={padT} width={barW + 4} height={plotH} fill="#0A44BD" fillOpacity={0.07} rx={2} />
              )}
              {aliveH > 0 && (
                <rect x={x} y={aliveY} width={barW} height={aliveH} fill="#15803d" rx={2} opacity={isHovered ? 1 : 0.88} />
              )}
              {deadH > 0 && (
                <rect x={x} y={deadY} width={barW} height={deadH} fill="#dc2626" rx={2} />
              )}
              {idx % labelStep === 0 && (
                <text x={x + barW / 2} y={height - 10} textAnchor="middle" className="fill-ed-ink-4 font-mono-ed text-[9px]">
                  {t.day.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && trends[hoverIdx] && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-ed-rule bg-ed-surface-2 px-3 py-1.5 font-mono-ed text-xs">
          <span className="font-bold text-ed-ink">{trends[hoverIdx].day}</span>
          <span className="text-emerald-700">Alive: {trends[hoverIdx].alive}</span>
          <span className="text-red-700">Dead: {trends[hoverIdx].dead}</span>
          <span className="text-ed-ink-3">Total: {trends[hoverIdx].total}</span>
        </div>
      )}
    </div>
  );
}

function LatencyAreaChart({ trends }: { trends: DailyTrend[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const points = trends.filter((t) => typeof t.avg_latency_ms === 'number');
  const width = 560;
  const height = 220;
  const padL = 44;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxMs = Math.max(200, ...points.map((p) => p.avg_latency_ms ?? 0));

  const coords = points.map((p, idx) => {
    const x = points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
    const y = padT + plotH * (1 - (p.avg_latency_ms ?? 0) / maxMs);
    return { x, y, ...p };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`
      : '';

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Average latency trend">
        <defs>
          <linearGradient id="latencyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0A44BD" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0A44BD" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          const val = Math.round(maxMs * ratio);
          return (
            <g key={ratio}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-ed-ink-4 font-mono-ed text-[10px]">
                {val}ms
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#latencyGrad)" />}
        {linePath && <path d={linePath} fill="none" stroke="#0A44BD" strokeWidth="2.5" strokeLinejoin="round" />}

        {coords.map((c, idx) => {
          const labelStep = Math.max(1, Math.ceil(coords.length / 7));
          const isHovered = hoverIdx === idx;
          return (
            <g
              key={c.day}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={c.x} cy={c.y} r={isHovered ? 6 : 3.5} fill="#0A44BD" stroke="#fff" strokeWidth="1.5" />
              {idx % labelStep === 0 && (
                <text x={c.x} y={height - 10} textAnchor="middle" className="fill-ed-ink-4 font-mono-ed text-[9px]">
                  {c.day.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && coords[hoverIdx] && (
        <div className="mt-2 flex items-center justify-between border border-ed-rule bg-ed-surface-2 px-3 py-1.5 font-mono-ed text-xs">
          <span className="font-bold text-ed-ink">{coords[hoverIdx].day}</span>
          <span className="text-ed-navy font-semibold">Avg Latency: {coords[hoverIdx].avg_latency_ms}ms</span>
        </div>
      )}
    </div>
  );
}

const CAUSE_COLORS: Record<string, string> = {
  botProtection: '#d97706',
  timeout: '#dc2626',
  http5xx: '#991b1b',
  http4xx: '#0A44BD',
  network: '#64748b',
};

function IncidentDonut({ causes }: { causes: IncidentCause[] }) {
  const total = causes.reduce((s, c) => s + c.count, 0);
  const r = 44;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-32 h-32 shrink-0">
        <svg viewBox="0 0 116 116" className="w-full h-full -rotate-90" role="img" aria-label="Incident causes breakdown">
          <circle cx="58" cy="58" r={r} fill="none" stroke="#e2e8f0" strokeWidth="14" />
          {total > 0 &&
            causes.map((c) => {
              if (c.count === 0) return null;
              const len = (c.count / total) * circ;
              const currentOffset = offset;
              offset += len;
              return (
                <circle
                  key={c.key}
                  cx="58"
                  cy="58"
                  r={r}
                  fill="none"
                  stroke={CAUSE_COLORS[c.key] ?? '#64748b'}
                  strokeWidth="14"
                  strokeDasharray={`${len} ${circ - len}`}
                  strokeDashoffset={-currentOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-ed text-xl font-bold text-ed-ink">{total}</span>
          <span className="font-mono-ed text-[9px] uppercase tracking-[0.12em] text-ed-ink-4">Failures</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {causes.map((c) => {
          const pct = total > 0 ? Math.round((c.count / total) * 100) : 0;
          return (
            <div key={c.key}>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="flex items-center gap-2 font-medium text-ed-ink">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full"
                    style={{ background: CAUSE_COLORS[c.key] ?? '#64748b' }}
                  />
                  {c.label}
                </span>
                <span className="font-mono-ed font-semibold text-ed-ink">
                  {c.count} <span className="text-ed-ink-4">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full bg-ed-surface-2 overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    background: CAUSE_COLORS[c.key] ?? '#64748b',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OverviewPage({ onNavigate }: { onNavigate: (path: RoutePath) => void }) {
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/overview?days=${days}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as OverviewResponse;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load overview');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [days]);

  const metrics = useMemo(() => {
    if (!data) return null;
    const projects = data.projects;
    const total = projects.length;
    const alive = projects.filter((p) => p.is_alive === 1).length;
    const dead = projects.filter((p) => p.is_alive === 0).length;
    const pending = projects.filter((p) => p.is_alive === null).length;

    const liveLatencies = projects
      .filter((p) => p.is_alive === 1 && typeof p.latency_ms === 'number')
      .map((p) => p.latency_ms as number)
      .sort((a, b) => a - b);

    const avgLatency =
      liveLatencies.length > 0
        ? Math.round(liveLatencies.reduce((a, b) => a + b, 0) / liveLatencies.length)
        : null;

    // Latency distribution buckets
    const buckets = [
      { label: '< 200ms (Fast)', count: 0, color: '#15803d' },
      { label: '200–500ms (Good)', count: 0, color: '#0A44BD' },
      { label: '500–1000ms (Moderate)', count: 0, color: '#d97706' },
      { label: '> 1000ms (Slow)', count: 0, color: '#b45309' },
      { label: 'Offline / Timeout', count: dead, color: '#dc2626' },
    ];
    for (const ms of liveLatencies) {
      if (ms < 200) buckets[0].count += 1;
      else if (ms < 500) buckets[1].count += 1;
      else if (ms < 1000) buckets[2].count += 1;
      else buckets[3].count += 1;
    }

    // Category health matrix
    const catMap = new Map<string, { category: string; total: number; alive: number; dead: number; pending: number; latencies: number[] }>();
    for (const p of projects) {
      const entry = catMap.get(p.category) ?? {
        category: p.category,
        total: 0,
        alive: 0,
        dead: 0,
        pending: 0,
        latencies: [],
      };
      entry.total += 1;
      if (p.is_alive === 1) {
        entry.alive += 1;
        if (typeof p.latency_ms === 'number') entry.latencies.push(p.latency_ms);
      } else if (p.is_alive === 0) {
        entry.dead += 1;
      } else {
        entry.pending += 1;
      }
      catMap.set(p.category, entry);
    }

    const categories = Array.from(catMap.values()).sort((a, b) => b.total - a.total);
    const offlineProjects = projects.filter((p) => p.is_alive === 0);

    const liveSorted = [...projects]
      .filter((p) => p.is_alive === 1 && typeof p.latency_ms === 'number')
      .sort((a, b) => (a.latency_ms ?? 0) - (b.latency_ms ?? 0));
    const fastest = liveSorted.slice(0, 6);
    const slowest = [...liveSorted].reverse().slice(0, 6);

    return {
      total,
      alive,
      dead,
      pending,
      avgLatency,
      buckets,
      categories,
      offlineProjects,
      fastest,
      slowest,
    };
  }, [data]);

  return (
    <section className="py-8 md:py-10">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ed-ink pb-5 mb-6">
          <div>
            <Eyebrow>BetterGov.ph Ecosystem Telemetry</Eyebrow>
            <h1 className="mt-1 font-display text-3xl md:text-4xl font-bold tracking-tight text-ed-ink">
              Live Fleet Status Overview
            </h1>
          </div>

          <div className="inline-flex border border-ed-rule bg-ed-surface-2 p-1" role="group" aria-label="Time range">
            {([
              { val: 1, label: '24 Hours' },
              { val: 7, label: '7 Days' },
              { val: 30, label: '30 Days' },
            ] as const).map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setDays(opt.val)}
                className={cn(
                  'px-3 py-1.5 font-mono-ed text-xs font-semibold transition-colors cursor-pointer',
                  days === opt.val ? 'bg-ed-navy text-white' : 'text-ed-ink-3 hover:text-ed-ink'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {loading && !data && (
          <div className="border border-ed-rule bg-white p-8 text-center font-mono-ed text-sm text-ed-ink-3">
            Loading telemetry overview…
          </div>
        )}

        {error && (
          <div className="border border-red-300 bg-red-50 p-4 font-mono-ed text-sm text-red-800">
            Unable to load overview: {error}
          </div>
        )}

        {data && metrics && (
          <div className="space-y-8">
            {/* Hero Fleet Health Panel */}
            <div className="border border-ed-rule bg-white p-5 md:p-6 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center gap-6">
                <FleetRadialGauge alive={metrics.alive} dead={metrics.dead} pending={metrics.pending} />

                <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="border border-ed-rule bg-ed-surface-2 p-4">
                    <div className="flex items-center gap-1.5 font-mono-ed text-[11px] uppercase tracking-[0.1em] text-ed-ink-4">
                      <Layers size={13} /> Monitored
                    </div>
                    <div className="mt-2 font-mono-ed text-2xl font-bold text-ed-ink">{metrics.total}</div>
                    <div className="mt-1 text-xs text-ed-ink-3">Active endpoints</div>
                  </div>

                  <div className="border border-emerald-200 bg-emerald-50/50 p-4">
                    <div className="flex items-center gap-1.5 font-mono-ed text-[11px] uppercase tracking-[0.1em] text-emerald-800">
                      <Activity size={13} /> Online
                    </div>
                    <div className="mt-2 font-mono-ed text-2xl font-bold text-emerald-700">{metrics.alive}</div>
                    <div className="mt-1 text-xs text-emerald-800/80">HTTP 2xx / 3xx</div>
                  </div>

                  <div className={cn('border p-4', metrics.dead > 0 ? 'border-red-200 bg-red-50/60' : 'border-ed-rule bg-ed-surface-2')}>
                    <div className={cn('flex items-center gap-1.5 font-mono-ed text-[11px] uppercase tracking-[0.1em]', metrics.dead > 0 ? 'text-red-800' : 'text-ed-ink-4')}>
                      <ServerCrash size={13} /> Offline
                    </div>
                    <div className={cn('mt-2 font-mono-ed text-2xl font-bold', metrics.dead > 0 ? 'text-red-700' : 'text-ed-ink')}>
                      {metrics.dead}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/incidents')}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ed-navy hover:underline cursor-pointer"
                    >
                      View incidents <ArrowRight size={11} />
                    </button>
                  </div>

                  <div className="border border-ed-rule bg-ed-surface-2 p-4">
                    <div className="flex items-center gap-1.5 font-mono-ed text-[11px] uppercase tracking-[0.1em] text-ed-ink-4">
                      <Gauge size={13} /> Avg Latency
                    </div>
                    <div className="mt-2 font-mono-ed text-2xl font-bold text-ed-navy">
                      {metrics.avgLatency !== null ? `${metrics.avgLatency}ms` : '—'}
                    </div>
                    <div className="mt-1 text-xs text-ed-ink-3">Live services</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 1: Stacked Outcomes & Latency Area Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-ed-rule bg-white p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <Eyebrow>Availability Trend</Eyebrow>
                    <h2 className="font-display text-lg font-bold text-ed-ink flex items-center gap-1.5">
                      Daily Check Outcomes
                      <HelpTip text="Hover over any bar to inspect alive vs. dead check counts for that day." />
                    </h2>
                  </div>
                  <div className="flex items-center gap-3 font-mono-ed text-[11px]">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-emerald-700 inline-block" /> Alive</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-red-600 inline-block" /> Dead</span>
                  </div>
                </div>
                {data.dailyTrends.length > 0 ? (
                  <OutcomesBarChart trends={data.dailyTrends} />
                ) : (
                  <div className="py-12 text-center font-mono-ed text-xs text-ed-ink-4">No check history yet.</div>
                )}
              </div>

              <div className="border border-ed-rule bg-white p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <Eyebrow>Performance Trend</Eyebrow>
                    <h2 className="font-display text-lg font-bold text-ed-ink flex items-center gap-1.5">
                      Response Latency Over Time
                      <HelpTip text="Mean response time (ms) across all monitored endpoints per day." />
                    </h2>
                  </div>
                  <Clock size={16} className="text-ed-navy" />
                </div>
                {data.dailyTrends.length > 0 ? (
                  <LatencyAreaChart trends={data.dailyTrends} />
                ) : (
                  <div className="py-12 text-center font-mono-ed text-xs text-ed-ink-4">No latency history yet.</div>
                )}
              </div>
            </div>

            {/* Row 2: Latency Distribution & Incident Causes Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-ed-rule bg-white p-5">
                <Eyebrow>Speed Profile</Eyebrow>
                <h2 className="font-display text-lg font-bold text-ed-ink mb-4">
                  Latency Distribution
                </h2>
                <div className="space-y-3">
                  {metrics.buckets.map((b) => {
                    const pct = metrics.total > 0 ? Math.round((b.count / metrics.total) * 100) : 0;
                    return (
                      <div key={b.label}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-ed-ink">{b.label}</span>
                          <span className="font-mono-ed font-semibold text-ed-ink">
                            {b.count} <span className="text-ed-ink-4">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-2.5 w-full bg-ed-surface-2 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, background: b.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border border-ed-rule bg-white p-5">
                <Eyebrow>Root Cause Analysis</Eyebrow>
                <h2 className="font-display text-lg font-bold text-ed-ink mb-4">
                  Incident Causes ({days}d)
                </h2>
                <IncidentDonut causes={data.incidentCauses} />
              </div>
            </div>

            {/* Row 3: Category Health Matrix */}
            <div className="border border-ed-rule bg-white p-5">
              <SectionHeader
                title="Category Health Matrix"
                meta={
                  <button
                    type="button"
                    onClick={() => onNavigate('/projects')}
                    className="inline-flex items-center gap-1 font-mono-ed text-xs font-semibold text-ed-navy hover:underline cursor-pointer"
                  >
                    Browse all projects <ArrowRight size={12} />
                  </button>
                }
              />
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {metrics.categories.map((cat) => {
                  const checked = cat.alive + cat.dead;
                  const pct = checked > 0 ? Math.round((cat.alive / checked) * 100) : 0;
                  const avg =
                    cat.latencies.length > 0
                      ? Math.round(cat.latencies.reduce((a, b) => a + b, 0) / cat.latencies.length)
                      : null;
                  return (
                    <div key={cat.category} className="border border-ed-rule bg-ed-surface-2 p-4">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="font-semibold text-sm text-ed-ink truncate">{cat.category}</span>
                        <span className="font-mono-ed text-xs font-bold text-ed-navy">
                          {checked > 0 ? `${pct}%` : '—'}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden flex mb-2.5">
                        {cat.alive > 0 && (
                          <div className="h-full bg-emerald-700" style={{ width: `${(cat.alive / cat.total) * 100}%` }} />
                        )}
                        {cat.dead > 0 && (
                          <div className="h-full bg-red-600" style={{ width: `${(cat.dead / cat.total) * 100}%` }} />
                        )}
                      </div>
                      <div className="flex items-center justify-between font-mono-ed text-[11px] text-ed-ink-3">
                        <span>{cat.alive}/{cat.total} up</span>
                        <span>{avg !== null ? `${avg}ms` : '—'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Row 4: Offline Watchlist + Fastest/Slowest Leaderboard */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="border border-ed-rule bg-white p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <Eyebrow>Attention Needed</Eyebrow>
                    <h2 className="font-display text-lg font-bold text-ed-ink">Offline Services</h2>
                  </div>
                  {metrics.offlineProjects.length > 0 && (
                    <Flag tone="red">{metrics.offlineProjects.length} Down</Flag>
                  )}
                </div>
                {metrics.offlineProjects.length === 0 ? (
                  <div className="border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 font-medium">
                    All checked services are currently responding normally.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {metrics.offlineProjects.slice(0, 6).map((p) => (
                      <div key={p.id} className="border border-red-200 bg-red-50/40 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-ed-ink truncate">{p.name}</span>
                          <Flag tone="red">{p.status_code ? `HTTP ${p.status_code}` : 'Timeout'}</Flag>
                        </div>
                        <div className="mt-1 font-mono-ed text-[11px] text-ed-ink-4 truncate">
                          {stripProtocol(p.url)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-ed-rule bg-white p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Zap size={16} className="text-emerald-700 shrink-0" />
                    <div>
                      <Eyebrow>Top Performers</Eyebrow>
                      <h2 className="font-display text-lg font-bold text-ed-ink">Fastest Endpoints</h2>
                    </div>
                  </div>
                  <Flag tone="success">Top {metrics.fastest.length}</Flag>
                </div>
                <div className="space-y-2.5">
                  {metrics.fastest.map((p, idx) => {
                    const maxFast = Math.max(100, ...(metrics.fastest.map((x) => x.latency_ms ?? 0)));
                    const barPct = Math.max(8, Math.round(((p.latency_ms ?? 0) / maxFast) * 100));
                    return (
                      <div key={p.id} className="border border-emerald-200/80 bg-emerald-50/30 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-ed-ink truncate">
                            <span className="font-mono-ed text-emerald-700 mr-1.5">#{idx + 1}</span>
                            {p.name}
                          </span>
                          <Flag tone="success">{p.latency_ms}ms</Flag>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-3">
                          <span className="font-mono-ed text-[11px] text-ed-ink-4 truncate">
                            {stripProtocol(p.url)}
                          </span>
                          <div className="w-20 h-1.5 bg-emerald-100 rounded-full overflow-hidden shrink-0">
                            <div className="h-full bg-emerald-700 rounded-full" style={{ width: `${barPct}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {metrics.fastest.length === 0 && (
                    <div className="text-xs text-ed-ink-4">No live latency data yet.</div>
                  )}
                </div>
              </div>

              <div className="border border-ed-rule bg-white p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                    <div>
                      <Eyebrow>Watchlist</Eyebrow>
                      <h2 className="font-display text-lg font-bold text-ed-ink">Slowest Endpoints</h2>
                    </div>
                  </div>
                  <Flag tone="default">Top {metrics.slowest.length}</Flag>
                </div>
                <div className="space-y-2.5">
                  {metrics.slowest.map((p, idx) => {
                    const maxSlow = Math.max(500, ...(metrics.slowest.map((x) => x.latency_ms ?? 0)));
                    const barPct = Math.max(12, Math.round(((p.latency_ms ?? 0) / maxSlow) * 100));
                    return (
                      <div key={p.id} className="border border-amber-200/80 bg-amber-50/30 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-ed-ink truncate">
                            <span className="font-mono-ed text-amber-700 mr-1.5">#{idx + 1}</span>
                            {p.name}
                          </span>
                          <span className="font-mono-ed text-[11px] font-bold px-2 py-0.5 bg-amber-100 text-amber-800 shrink-0">
                            {p.latency_ms}ms
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-3">
                          <span className="font-mono-ed text-[11px] text-ed-ink-4 truncate">
                            {stripProtocol(p.url)}
                          </span>
                          <div className="w-20 h-1.5 bg-amber-100 rounded-full overflow-hidden shrink-0">
                            <div className="h-full bg-amber-600 rounded-full" style={{ width: `${barPct}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {metrics.slowest.length === 0 && (
                    <div className="text-xs text-ed-ink-4">No live latency data yet.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}
