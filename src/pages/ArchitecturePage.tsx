import { Container, Eyebrow, Notice, SectionHeader } from '../components/ui';

export function ArchitecturePage() {
  return (
    <>
      <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-16 max-md:py-7">
        <Container>
          <Eyebrow tone="navy">System Design</Eyebrow>
          <h1 className="mt-3 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
            Schedule &amp; Architecture
          </h1>
          <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
            Engineered to run indefinitely at $0/month on Cloudflare Workers, Cron Triggers, D1,
            and Workers Static Assets.
          </p>
        </Container>
      </section>

      <section className="mt-16 max-md:mt-8">
        <Container>
          <SectionHeader
            title="Free-Tier Resource Budget"
            meta={
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                Hard-capped · No surprise billing
              </span>
            }
          />

          <div className="divide-y divide-ed-rule border-y border-ed-rule">
            <div className="grid grid-cols-[240px_1fr] gap-6 py-5 max-md:grid-cols-1 max-md:gap-1.5">
              <div className="font-mono-ed text-[11px] uppercase tracking-[0.12em] text-ed-ink-3">
                Cron Schedule
              </div>
              <div className="font-sans-ed text-sm leading-relaxed text-ed-ink-2">
                <strong className="font-semibold text-ed-ink">Every 5 minutes</strong> (
                <code className="font-mono-ed text-xs">*/5 * * * *</code>) — 288 Worker invocations
                per day out of 100,000 free daily requests. Due intervals by tab:{' '}
                <strong className="font-semibold text-ed-ink">Projects (10m)</strong>,{' '}
                <strong className="font-semibold text-ed-ink">APIs (15m)</strong>, and{' '}
                <strong className="font-semibold text-ed-ink">BetterLGU (20m)</strong>.
              </div>
            </div>

            <div className="grid grid-cols-[240px_1fr] gap-6 py-5 max-md:grid-cols-1 max-md:gap-1.5">
              <div className="font-mono-ed text-[11px] uppercase tracking-[0.12em] text-ed-ink-3">
                Batching Strategy
              </div>
              <div className="font-sans-ed text-sm leading-relaxed text-ed-ink-2">
                Checks up to <strong className="font-semibold text-ed-ink">20 projects</strong> per
                cron run (oldest checked first) to remain safely below Cloudflare&apos;s
                50-subrequest per-invocation Free Tier limit.
              </div>
            </div>

            <div className="grid grid-cols-[240px_1fr] gap-6 py-5 max-md:grid-cols-1 max-md:gap-1.5">
              <div className="font-mono-ed text-[11px] uppercase tracking-[0.12em] text-ed-ink-3">
                Database &amp; Retention
              </div>
              <div className="font-sans-ed text-sm leading-relaxed text-ed-ink-2">
                <strong className="font-semibold text-ed-ink">Cloudflare D1 (SQLite)</strong> stores
                current project statuses and history logs (~11,520 row writes/day out of 100,000
                free daily writes; healthy logs older than 30 days are pruned automatically while
                downtime incidents are preserved).
              </div>
            </div>

            <div className="grid grid-cols-[240px_1fr] gap-6 py-5 max-md:grid-cols-1 max-md:gap-1.5">
              <div className="font-mono-ed text-[11px] uppercase tracking-[0.12em] text-ed-ink-3">
                Public Endpoint Safety
              </div>
              <div className="font-sans-ed text-sm leading-relaxed text-ed-ink-2">
                Production visitors only read cached status data from D1. Manual check triggers are
                disabled in production unless authenticated with{' '}
                <code className="font-mono-ed text-xs">CHECK_SECRET</code>.
              </div>
            </div>
          </div>

          <Notice
            eyebrow="Zero-Cost Hosting"
            title="Static assets &amp; API served from one Worker"
            className="mt-10"
          >
            <p>
              The React + Tailwind v4 frontend compiles to static files served via Cloudflare
              Workers Static Assets (unlimited free bandwidth), while <code className="font-mono-ed text-xs">/api/status</code> and{' '}
              <code className="font-mono-ed text-xs">/api/history</code> read directly from D1.
            </p>
          </Notice>
        </Container>
      </section>
    </>
  );
}
