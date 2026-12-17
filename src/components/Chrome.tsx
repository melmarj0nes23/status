import { useEffect, useState } from 'react';
import { Menu, RefreshCw, X } from 'lucide-react';
import { cn } from '../lib/cn';
import { Button, Container, Flag } from './ui';

export type RoutePath =
  | '/overview'
  | '/projects'
  | '/apis'
  | '/betterlgu'
  | '/incidents'
  | '/history'
  | '/architecture'
  | '/admin';

const NAV_ITEMS: { path: RoutePath; label: string }[] = [
  { path: '/overview', label: 'Status Overview' },
  { path: '/projects', label: 'Projects' },
  { path: '/apis', label: 'APIs' },
  { path: '/betterlgu', label: 'BetterLGU' },
  { path: '/incidents', label: 'Incidents' },
  { path: '/history', label: 'Historical Data' },
  { path: '/architecture', label: 'Schedule & Architecture' },
];

export function Masthead({
  currentPath,
  onNavigate,
  onCheckNow,
  isChecking,
  showCheckNow = false,
}: {
  currentPath: RoutePath;
  onNavigate: (path: RoutePath) => void;
  onCheckNow: () => void;
  isChecking: boolean;
  showCheckNow?: boolean;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const today = new Intl.DateTimeFormat('en-PH', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: RoutePath) => {
    e.preventDefault();
    onNavigate(path);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header className="bg-white font-sans-ed text-ed-ink antialiased">
        {/* Tier 1: PhaseBanner (hidden on mobile, scrolls on desktop) */}
        <div className="max-md:hidden bg-ed-navy-2 text-white">
          <Container className="flex flex-wrap items-center gap-3 py-2 text-[13px] max-md:text-[12px]">
            <Flag tone="inverse">Beta</Flag>
            <span>
              Independent uptime monitor for BetterGov.ph civic tech projects.
              <a
                href="https://about.bettergov.ph/projects/"
                className="ml-2 inline-block whitespace-nowrap bg-ed-navy-ink px-2 py-0.5 font-semibold text-white no-underline hover:underline"
              >
                View Projects Index
              </a>
            </span>
          </Container>
        </div>

        {/* Tier 2: MastheadTop (hidden on mobile, scrolls on desktop) */}
        <div className="max-md:hidden border-b border-ed-rule">
          <Container className="flex items-center gap-6 py-2.5 font-serif-ed text-[12px] text-ed-ink-3">
            <span className="tabular-nums">{today}</span>
            <span className="text-ed-rule-strong" aria-hidden="true">
              |
            </span>
            <span>Free-Tier Automated Monitor (15m Cron)</span>
            <nav aria-label="Utility" className="ml-auto flex items-center gap-4">
              <a
                href="https://bettergov.ph"
                className="text-ed-ink-3 no-underline hover:text-ed-navy hover:underline"
              >
                BetterGov.ph
              </a>
              <span className="text-ed-rule-strong" aria-hidden="true">
                |
              </span>
              <a
                href="https://about.bettergov.ph/projects/"
                className="text-ed-ink-3 no-underline hover:text-ed-navy hover:underline"
              >
                Projects
              </a>
              <span className="text-ed-rule-strong" aria-hidden="true">
                |
              </span>
              <a
                href="https://github.com/bettergovph"
                className="text-ed-ink-3 no-underline hover:text-ed-navy hover:underline"
              >
                GitHub
              </a>
            </nav>
          </Container>
        </div>
      </header>

      {/* Persistent Sticky LogoRow + PrimaryNav (Mobile & Desktop) */}
      <div className="sticky top-0 z-40 bg-white font-sans-ed text-ed-ink antialiased border-b-2 border-b-ed-navy-ink">
        {/* Tier 3: LogoRow */}
        <Container className="grid grid-cols-[auto_1fr_auto] items-center gap-8 py-4 max-md:grid-cols-[auto_auto] max-md:justify-between max-md:gap-3 max-md:py-3">
          <a
            href="/overview"
            onClick={(e) => handleLinkClick(e, '/overview')}
            className="flex items-center gap-3 no-underline text-ed-ink"
          >
            <img
              src="/logo.png"
              alt="BetterGov.ph logo"
              width={48}
              height={42}
              className="h-12 w-auto object-contain max-md:h-9"
            />
            <div className="flex flex-col">
              <span className="font-serif-ed text-xl font-bold tracking-[-0.02em] text-ed-ink max-md:text-base">
                BETTERGOV.PH
              </span>
              <span className="font-mono-ed text-[10px] uppercase tracking-[0.14em] text-ed-ink-3">
                Project Status
              </span>
            </div>
          </a>

          <div className="max-xl:hidden border-l border-ed-rule pl-6 font-mono-ed text-[10px] uppercase leading-tight tracking-[0.16em] text-ed-ink-3 max-w-[340px]">
            One government, one front door — civic tech health &amp; uptime directory
          </div>

          <div className="flex items-center gap-2.5">
            {showCheckNow && (
              <Button
                type="button"
                variant="solid"
                size="md"
                onClick={onCheckNow}
                disabled={isChecking}
                aria-label="Run health check batch now"
                className="max-md:h-9 max-md:px-3 max-md:text-xs"
              >
                <RefreshCw size={15} className={isChecking ? 'animate-spin' : ''} aria-hidden="true" />
                <span>{isChecking ? 'Checking...' : 'Check now'}</span>
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {mobileMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
              <span className="max-sm:sr-only">Menu</span>
            </Button>
          </div>
        </Container>

        {/* Tier 4: PrimaryNav (Desktop) */}
        <nav aria-label="Primary" className="max-lg:hidden border-t border-ed-rule bg-white">
          <Container className="flex flex-wrap items-stretch justify-start">
            {NAV_ITEMS.map((item) => {
              const active = currentPath === item.path;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleLinkClick(e, item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-3 font-serif-ed text-base font-semibold no-underline transition-colors',
                    active
                      ? 'bg-ed-navy-tint text-ed-navy'
                      : 'text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                  )}
                >
                  {item.label}
                </a>
              );
            })}
            <a
              href="https://about.bettergov.ph/projects/"
              className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-3 font-serif-ed text-base font-semibold text-ed-ink-2 no-underline transition-colors hover:bg-ed-navy-tint hover:text-ed-navy"
            >
              about.bettergov.ph/projects
            </a>
          </Container>
        </nav>
      </div>

      {/* MobileMenu Full-Screen Overlay (< lg) */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 flex flex-col bg-white lg:hidden overflow-y-auto"
        >
          <Container className="flex items-center justify-between border-b-2 border-ed-navy-ink py-3">
            <a
              href="/overview"
              onClick={(e) => handleLinkClick(e, '/overview')}
              className="flex items-center gap-3 no-underline text-ed-ink"
            >
              <img
                src="/logo.png"
                alt="BetterGov.ph logo"
                width={36}
                height={32}
                className="h-9 w-auto object-contain"
              />
              <div className="flex flex-col">
                <span className="font-serif-ed text-base font-bold tracking-[-0.02em] text-ed-ink">
                  BETTERGOV.PH
                </span>
                <span className="font-mono-ed text-[10px] uppercase tracking-[0.14em] text-ed-ink-3">
                  Project Status
                </span>
              </div>
            </a>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={16} aria-hidden="true" />
              <span>Close</span>
            </Button>
          </Container>

          <Container className="flex flex-1 flex-col justify-between py-6">
            <nav aria-label="Mobile navigation" className="divide-y divide-ed-rule border-b border-ed-rule">
              {NAV_ITEMS.map((item) => {
                const active = currentPath === item.path;
                return (
                  <a
                    key={item.path}
                    href={item.path}
                    onClick={(e) => handleLinkClick(e, item.path)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'block py-4 font-serif-ed text-xl font-semibold no-underline transition-colors',
                      active
                        ? 'text-ed-navy'
                        : 'text-ed-ink-2 hover:text-ed-navy'
                    )}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>

            <div className="mt-8 border-t border-ed-rule pt-5 flex flex-col gap-3 font-sans-ed text-sm text-ed-ink-3">
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-ed-ink-3">
                External Links
              </span>
              <div className="flex flex-wrap items-center gap-5">
                <a href="https://bettergov.ph" className="text-ed-navy no-underline hover:underline">
                  BetterGov.ph
                </a>
                <a href="https://about.bettergov.ph/projects/" className="text-ed-navy no-underline hover:underline">
                  Projects Index
                </a>
                <a href="https://github.com/bettergovph" className="text-ed-navy no-underline hover:underline">
                  GitHub
                </a>
              </div>
            </div>
          </Container>
        </div>
      )}
    </>
  );
}

export function Footer({ onNavigate }: { onNavigate: (path: RoutePath) => void }) {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: RoutePath) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="mt-20 bg-ed-navy-ink pb-7 pt-[60px] font-sans-ed text-[13px] text-white/75 max-md:mt-12 max-md:pb-6 max-md:pt-10">
      <Container>
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-10 border-b border-white/10 pb-12 max-lg:grid-cols-[1fr_1fr] max-md:gap-7 max-md:pb-8 max-[480px]:grid-cols-1">
          <div className="max-md:col-span-full">
            <div className="flex items-center gap-3 text-white">
              <img
                src="/logo.png"
                alt="BetterGov.ph logo"
                width={40}
                height={35}
                className="h-10 w-auto object-contain brightness-0 invert"
              />
              <span className="font-serif-ed text-lg font-bold tracking-[-0.02em]">
                BETTERGOV.PH
              </span>
            </div>
            <p className="mt-4 max-w-[340px] leading-relaxed text-white/60">
              Automated availability monitor for BetterGov.ph volunteer-led civic technology
              projects.
            </p>
            <p className="mt-2 max-w-[340px] leading-relaxed text-white/60">
              Built to run at $0/month on Cloudflare Workers, Cron Triggers, and D1 Free Tier.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Flag tone="outline" className="border-white/25 text-white/70">
                v1.0.0
              </Flag>
              <Flag tone="outline" className="border-white/25 text-white/70">
                Open Source
              </Flag>
            </div>
          </div>

          <div>
            <h3 className="mb-[18px] font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-white">
              Projects
            </h3>
            <ul className="space-y-2.5">
              <li>
                <a href="https://bettergov.ph" className="text-white/80 no-underline hover:text-white hover:underline">
                  BetterGov.ph Portal
                </a>
              </li>
              <li>
                <a href="https://audits.bettergov.ph" className="text-white/80 no-underline hover:text-white hover:underline">
                  Public Audits
                </a>
              </li>
              <li>
                <a href="https://salaries.bettergov.ph" className="text-white/80 no-underline hover:text-white hover:underline">
                  Salaries &amp; Allowances
                </a>
              </li>
              <li>
                <a href="https://placecheck.bettergov.ph" className="text-white/80 no-underline hover:text-white hover:underline">
                  PlaceCheck
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-[18px] font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-white">
              Monitor
            </h3>
            <ul className="space-y-2.5">
              {NAV_ITEMS.map((item) => (
                <li key={item.path}>
                  <a
                    href={item.path}
                    onClick={(e) => handleLinkClick(e, item.path)}
                    className="text-white/80 no-underline hover:text-white hover:underline"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-[18px] font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-white">
              About
            </h3>
            <ul className="space-y-2.5">
              <li>
                <a href="https://about.bettergov.ph/projects/" className="text-white/80 no-underline hover:text-white hover:underline">
                  Projects Index
                </a>
              </li>
              <li>
                <a href="https://github.com/bettergovph" className="text-white/80 no-underline hover:text-white hover:underline">
                  GitHub Organization
                </a>
              </li>
              <li>
                <a href="https://civictech.ph" className="text-white/80 no-underline hover:text-white hover:underline">
                  CivicTech.ph
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 font-mono-ed text-[11px] uppercase tracking-[0.1em] text-white/70 max-md:text-[10px]">
          MIT · BETTERGOV.PH STATUS MONITOR · CLOUDFLARE WORKERS + D1 FREE TIER
        </div>
      </Container>
    </footer>
  );
}
