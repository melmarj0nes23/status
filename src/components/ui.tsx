import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '../lib/cn';

export function Container({
  children,
  narrow = false,
  className,
}: {
  children: ReactNode;
  narrow?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full px-4 md:px-6 xl:px-8',
        narrow ? 'max-w-[65rem]' : 'max-w-[94rem]',
        className
      )}
    >
      {children}
    </div>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'solid' | 'ghost';
  size?: 'md' | 'sm';
}

export function Button({
  variant = 'solid',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2.5 font-sans-ed font-medium no-underline transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'md' ? 'h-11 px-5 text-sm' : 'h-9 px-3.5 text-xs',
        variant === 'solid'
          ? 'border border-ed-navy bg-ed-navy text-white hover:bg-ed-navy-2 hover:border-ed-navy-2'
          : 'border border-ed-navy bg-transparent text-ed-navy hover:bg-ed-navy hover:text-white',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Eyebrow({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: 'default' | 'onDark' | 'navy' | 'red';
  className?: string;
}) {
  const tones = {
    default: 'text-ed-ink-3',
    onDark: 'text-white/70',
    navy: 'text-ed-navy',
    red: 'text-ed-red',
  };
  return (
    <span
      className={cn(
        'font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em]',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Flag({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: 'default' | 'navy' | 'red' | 'success' | 'outline' | 'inverse';
  className?: string;
}) {
  const tones = {
    default: 'bg-ed-paper-2 text-ed-ink-2 border-ed-rule-strong',
    navy: 'bg-ed-navy text-white border-ed-navy',
    red: 'bg-ed-red text-white border-ed-red',
    success: 'bg-success-700 text-white border-success-700',
    outline: 'bg-transparent text-ed-ink-2 border-ed-rule-strong',
    inverse: 'bg-white text-ed-navy-2 border-white font-semibold',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 border px-2 py-[3px] font-mono-ed text-[10px] uppercase tracking-[0.14em] whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function SectionHeader({
  title,
  meta,
  onDark = false,
  className,
}: {
  title: string;
  meta?: ReactNode;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1 max-md:mb-3', className)}>
      <h2
        className={cn(
          'font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] max-md:text-[19px]',
          onDark ? 'text-white' : 'text-ed-ink'
        )}
      >
        {title}
      </h2>
      {meta && (
        <div
          className={cn(
            'md:ml-auto font-sans-ed text-[13px] max-md:w-full max-md:text-xs',
            onDark ? 'text-white/80' : 'text-ed-ink-3'
          )}
        >
          {meta}
        </div>
      )}
    </div>
  );
}

export function ArrowLink({
  href,
  children,
  external = false,
  className,
}: {
  href: string;
  children: ReactNode;
  external?: boolean;
  className?: string;
}) {
  return (
    <a
      href={href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      className={cn(
        'inline-flex items-center gap-2 border-b border-ed-navy pb-0.5 font-sans-ed text-sm font-medium text-ed-navy no-underline transition-colors hover:border-ed-red hover:text-ed-red',
        className
      )}
    >
      <span>{children}</span>
      <ArrowRight size={14} aria-hidden="true" />
    </a>
  );
}

export function Notice({
  eyebrow,
  title,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <aside className={cn('border-l-4 border-ed-navy bg-ed-paper-2 p-6 max-md:p-5', className)}>
      <Eyebrow tone="navy">{eyebrow}</Eyebrow>
      <h3 className="mt-2 font-serif-ed text-[22px] font-semibold leading-snug text-ed-ink max-md:text-[18px]">
        {title}
      </h3>
      <div className="mt-2 font-sans-ed text-sm leading-relaxed text-ed-ink-2">{children}</div>
    </aside>
  );
}
