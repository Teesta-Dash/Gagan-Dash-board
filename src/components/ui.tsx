import { useId, type ReactNode } from 'react';
import { motion } from 'framer-motion';

export function Panel({
  children,
  className = '',
  delay = 0,
  hover = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  hover?: boolean;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`panel ${hover ? 'panel-hover' : ''} ${className}`}
    >
      {children}
    </motion.section>
  );
}

export function PanelHeader({
  title,
  subtitle,
  right,
  icon,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold tracking-[0.14em] text-fog-100 uppercase">
          {icon}
          {title}
        </h3>
        {subtitle && <p className="mt-1 text-xs leading-relaxed text-fog-500">{subtitle}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  title,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'amber' | 'teal' | 'blue' | 'lime' | 'violet' | 'rose' | 'emerald';
  title?: string;
}) {
  const tones: Record<string, string> = {
    neutral: 'border-white/10 bg-white/[0.04] text-fog-300',
    amber: 'border-labsa/30 bg-labsa/10 text-labsa',
    teal: 'border-spent/30 bg-spent/10 text-spent',
    blue: 'border-lab/30 bg-lab/10 text-lab',
    lime: 'border-acid/30 bg-acid/10 text-acid',
    violet: 'border-order/30 bg-order/10 text-order',
    rose: 'border-due/30 bg-due/10 text-due',
    emerald: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  };
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px] tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
}: {
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (v: T) => void;
  size?: 'xs' | 'sm';
}) {
  const uid = useId();
  return (
    <div className="inline-flex rounded-lg border border-white/10 bg-ink-950/70 p-0.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`relative rounded-[7px] px-2.5 ${size === 'xs' ? 'py-1 text-[11px]' : 'py-1.5 text-xs'} font-medium transition-colors ${
              active ? 'text-ink-950' : 'text-fog-300 hover:text-fog-100'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-${uid}`}
                className="absolute inset-0 rounded-[7px]"
                style={{ background: o.color ?? 'var(--color-fog-100)' }}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              />
            )}
            <span className="relative z-10">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; shape?: 'bar' | 'line' }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5 text-[11px] text-fog-300">
          {i.shape === 'line' ? (
            <span className="h-0.5 w-3.5 rounded-full" style={{ background: i.color }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function Callout({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warn' | 'ok';
  title: string;
  children?: ReactNode;
}) {
  const map = {
    info: 'border-white/10 bg-white/[0.03] text-fog-300',
    warn: 'border-labsa/25 bg-labsa/[0.07] text-fog-300',
    ok: 'border-emerald-400/25 bg-emerald-400/[0.06] text-fog-300',
  };
  const dot = { info: 'bg-fog-500', warn: 'bg-labsa', ok: 'bg-emerald-400' };
  return (
    <div className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${map[tone]}`}>
      <p className="flex items-center gap-2 font-medium text-fog-100">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot[tone]}`} />
        {title}
      </p>
      {children && <div className="mt-1.5 pl-3.5 text-fog-500">{children}</div>}
    </div>
  );
}

export function Empty({ text = 'No rows for this selection' }: { text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="h-9 w-9 rounded-full border border-dashed border-white/15" />
      <p className="text-xs text-fog-500">{text}</p>
    </div>
  );
}

export function SourceTag({ sheet, row }: { sheet: string; row: number }) {
  return (
    <span
      title={`${sheet} sheet, row ${row}`}
      className="inline-flex items-center rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-fog-500"
    >
      {sheet}!{row}
    </span>
  );
}