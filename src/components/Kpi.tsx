import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

export function useCountUp(value: number, duration = 900): number {
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    const to = isFinite(value) ? value : 0;
    if (from === to) {
      setDisplay(to);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      fromRef.current = to;
    };
  }, [value, duration]);

  return display;
}

export function AnimatedNumber({
  value,
  format,
  duration = 900,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
}) {
  const v = useCountUp(value, duration);
  return <span className="tabular">{format(v)}</span>;
}

export function Sparkline({
  values,
  color,
  width = 96,
  height = 28,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const pad = 3;
  const pts = values.map((v, i) => {
    const x = pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${height} L${pts[0][0].toFixed(1)},${height} Z`;
  const id = `sp-${color.replace('#', '')}-${values.length}-${Math.round(max)}`;
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path
        d={area}
        fill={`url(#${id})`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.25 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: 'easeOut' }}
      />
      <motion.circle
        cx={last[0]}
        cy={last[1]}
        r={2.4}
        fill={color}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.9, type: 'spring', stiffness: 300 }}
      />
    </svg>
  );
}

export interface KpiProps {
  label: string;
  value: number;
  format: (n: number) => string;
  sub?: ReactNode;
  delta?: number | null;
  deltaLabel?: string;
  spark?: number[];
  color: string;
  icon?: ReactNode;
  delay?: number;
  invertDelta?: boolean;
}

export function Kpi({
  label,
  value,
  format,
  sub,
  delta,
  deltaLabel,
  spark,
  color,
  icon,
  delay = 0,
  invertDelta = false,
}: KpiProps) {
  const positive = delta === null || delta === undefined ? null : invertDelta ? delta < 0 : delta > 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className="panel panel-hover group relative overflow-hidden p-4"
    >
      <span
        className="pointer-events-none absolute -top-16 -right-16 h-32 w-32 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-45"
        style={{ background: color }}
      />
      <div className="relative flex items-start justify-between gap-2">
        <p className="truncate text-[11px] font-medium tracking-[0.13em] text-fog-500 uppercase">{label}</p>
        {icon && <span className="shrink-0" style={{ color }}>{icon}</span>}
      </div>
      <p className="relative mt-2.5 text-[22px] leading-none font-semibold tracking-tight whitespace-nowrap text-fog-100 sm:text-[25px]">
        <AnimatedNumber value={value} format={format} />
      </p>
      <div className="relative mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0 space-y-1 text-[11.5px] text-fog-500">
          {delta !== null && delta !== undefined && isFinite(delta) && (
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10.5px] ${
                positive === null
                  ? 'bg-white/5 text-fog-300'
                  : positive
                    ? 'bg-emerald-400/12 text-emerald-300'
                    : 'bg-due/12 text-due'
              }`}
            >
              {Math.abs(delta) < 0.001 ? <Minus className="h-3 w-3" /> : positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(delta * 100).toFixed(1)}%
            </span>
          )}
          {deltaLabel && <span className="ml-1.5 font-mono text-[10.5px] text-fog-700">{deltaLabel}</span>}
          {sub && <div className="truncate text-fog-300">{sub}</div>}
        </div>
        {spark && spark.length > 1 && (
          <div className="shrink-0">
            <Sparkline values={spark} color={color} width={78} height={26} />
          </div>
        )}
      </div>
    </motion.div>
  );
}