import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

export function useMeasure<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setWidth((prev) => (Math.abs(prev - w) > 0.5 ? w : prev));
    });
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const norm = v / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return step * mag;
}

function ticks(max: number, count = 4): number[] {
  const out: number[] = [];
  for (let i = 0; i <= count; i++) out.push((max / count) * i);
  return out;
}

/* ------------------------------------------------------------------ */
/* Grouped bars with optional line overlay                             */
/* ------------------------------------------------------------------ */

export interface BarSeries {
  key: string;
  label: string;
  color: string;
}
export interface LineSeries {
  key: string;
  label: string;
  color: string;
}
export interface CategoryDatum {
  key: string;
  label: string;
  bars: Record<string, number>;
  lines?: Record<string, number | null>;
}

export function GroupedBars({
  data,
  series,
  lines = [],
  height = 260,
  formatBar = (n) => n.toFixed(0),
  formatLine = (n) => n.toFixed(0),
  highlightKey = null,
  onSelectCategory,
  labelEvery = 1,
  barUnit,
  lineUnit,
}: {
  data: CategoryDatum[];
  series: BarSeries[];
  lines?: LineSeries[];
  height?: number;
  formatBar?: (n: number) => string;
  formatLine?: (n: number) => string;
  highlightKey?: string | null;
  onSelectCategory?: (key: string) => void;
  labelEvery?: number;
  barUnit?: string;
  lineUnit?: string;
}) {
  const [ref, width] = useMeasure<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const hasLines = lines.length > 0;
  const padL = 46;
  const padR = hasLines ? 52 : 12;
  const padT = 14;
  const padB = 26;
  const w = Math.max(width, 240);
  const plotW = w - padL - padR;
  const plotH = height - padT - padB;

  const barMax = useMemo(() => {
    let m = 0;
    data.forEach((d) => {
      series.forEach((s) => {
        m = Math.max(m, Math.abs(d.bars[s.key] ?? 0));
      });
    });
    return niceMax(m || 1);
  }, [data, series]);

  const lineRange = useMemo(() => {
    if (!hasLines) return { min: 0, max: 1 };
    let min = Infinity;
    let max = -Infinity;
    data.forEach((d) => {
      lines.forEach((l) => {
        const v = d.lines?.[l.key];
        if (v !== null && v !== undefined && isFinite(v)) {
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
      });
    });
    if (!isFinite(min) || !isFinite(max)) return { min: 0, max: 1 };
    const pad = (max - min) * 0.25 || Math.abs(max) * 0.1 || 1;
    return { min: Math.max(0, min - pad), max: max + pad };
  }, [data, lines, hasLines]);

  const groupW = data.length ? plotW / data.length : plotW;
  const innerW = Math.min(groupW * 0.74, series.length * 26);
  const barW = series.length ? innerW / series.length : innerW;

  const yBar = (v: number) => padT + plotH - (Math.max(0, v) / barMax) * plotH;
  const yLine = (v: number) =>
    padT + plotH - ((v - lineRange.min) / (lineRange.max - lineRange.min || 1)) * plotH;

  const linePaths = lines.map((l) => {
    const pts: { x: number; y: number; v: number; i: number }[] = [];
    data.forEach((d, i) => {
      const v = d.lines?.[l.key];
      if (v === null || v === undefined || !isFinite(v)) return;
      pts.push({ x: padL + groupW * (i + 0.5), y: yLine(v), v, i });
    });
    const d = pts.map((p, k) => `${k === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return { line: l, pts, d };
  });

  const sig = `${data.length}-${series.map((s) => s.key).join()}-${Math.round(barMax)}`;

  return (
    <div ref={ref} className="relative w-full select-none">
      {width > 0 && (
        <svg width={w} height={height} className="block overflow-visible">
          {/* grid + left axis */}
          {ticks(barMax).map((t, i) => {
            const y = yBar(t);
            return (
              <g key={i}>
                <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(148,163,184,0.10)" strokeDasharray={i === 0 ? undefined : '3 4'} />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" className="fill-fog-700 font-mono text-[10px]">
                  {formatBar(t)}
                </text>
              </g>
            );
          })}

          {/* right axis for lines */}
          {hasLines &&
            [0, 0.5, 1].map((f, i) => {
              const v = lineRange.min + (lineRange.max - lineRange.min) * f;
              const y = yLine(v);
              return (
                <text key={i} x={w - padR + 8} y={y + 3.5} className="fill-fog-700 font-mono text-[10px]">
                  {formatLine(v)}
                </text>
              );
            })}

          {/* category hover band */}
          {hover !== null && (
            <rect
              x={padL + groupW * hover}
              y={padT}
              width={groupW}
              height={plotH}
              fill="var(--track)"
              rx={6}
            />
          )}

          {/* bars */}
          {data.map((d, i) => {
            const gx = padL + groupW * i + (groupW - innerW) / 2;
            const dimmed = highlightKey !== null && highlightKey !== d.key;
            return (
              <g key={d.key} opacity={dimmed ? 0.38 : 1} className="transition-opacity duration-300">
                {series.map((s, si) => {
                  const v = Math.max(0, d.bars[s.key] ?? 0);
                  const h = (v / barMax) * plotH;
                  const x = gx + si * barW;
                  return (
                    <motion.rect
                      key={s.key}
                      x={x + barW * 0.09}
                      width={Math.max(2, barW * 0.82)}
                      rx={Math.min(4, barW * 0.25)}
                      fill={s.color}
                      initial={{ y: padT + plotH, height: 0 }}
                      animate={{ y: padT + plotH - h, height: h }}
                      transition={{
                        type: 'spring',
                        stiffness: 130,
                        damping: 20,
                        delay: Math.min(0.5, i * 0.035 + si * 0.02),
                      }}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* lines */}
          {linePaths.map(({ line, pts, d }) => (
            <g key={line.key}>
              <motion.path
                key={`${line.key}-${sig}-${pts.length}`}
                d={d}
                fill="none"
                stroke={line.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.2, ease: 'easeInOut', delay: 0.15 }}
              />
              {pts.map((p) => (
                <motion.circle
                  key={`${line.key}-${p.i}`}
                  cx={p.x}
                  cy={p.y}
                  r={2.6}
                  fill="var(--dot-fill)"
                  stroke={line.color}
                  strokeWidth={1.8}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.4 + p.i * 0.03, type: 'spring', stiffness: 320 }}
                />
              ))}
            </g>
          ))}

          {/* x labels */}
          {data.map((d, i) =>
            i % labelEvery === 0 ? (
              <text
                key={d.key}
                x={padL + groupW * (i + 0.5)}
                y={height - 8}
                textAnchor="middle"
                className={`font-mono text-[10px] ${highlightKey === d.key ? 'fill-fog-100' : 'fill-fog-500'}`}
              >
                {d.label}
              </text>
            ) : null,
          )}

          {/* hit areas */}
          {data.map((d, i) => (
            <rect
              key={`hit-${d.key}`}
              x={padL + groupW * i}
              y={padT}
              width={groupW}
              height={plotH + padB}
              fill="transparent"
              className={onSelectCategory ? 'cursor-pointer' : 'cursor-default'}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onSelectCategory?.(d.key)}
            />
          ))}
        </svg>
      )}

      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute z-20 min-w-[150px] -translate-x-1/2 rounded-lg border border-white/15 bg-ink-900/95 px-3 py-2 shadow-xl backdrop-blur"
          style={{
            left: Math.min(Math.max(padL + groupW * (hover + 0.5), 90), w - 90),
            top: 4,
          }}
        >
          <p className="mb-1.5 font-mono text-[10.5px] tracking-wide text-fog-500 uppercase">{data[hover].label}</p>
          <div className="space-y-1">
            {series.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-fog-300">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="tabular font-mono text-fog-100">
                  {formatBar(data[hover].bars[s.key] ?? 0)}
                  {barUnit ? ` ${barUnit}` : ''}
                </span>
              </div>
            ))}
            {lines.map((l) => {
              const v = data[hover].lines?.[l.key];
              return (
                <div key={l.key} className="flex items-center justify-between gap-4 text-xs">
                  <span className="flex items-center gap-1.5 text-fog-300">
                    <span className="h-0.5 w-3 rounded-full" style={{ background: l.color }} />
                    {l.label}
                  </span>
                  <span className="tabular font-mono text-fog-100">
                    {v === null || v === undefined ? '—' : formatLine(v)}
                    {lineUnit ? ` ${lineUnit}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Horizontal leaderboard                                              */
/* ------------------------------------------------------------------ */

export function HBarList({
  items,
  format,
  color = '#f5b041',
  max,
  subFormat,
  emptyText = 'Nothing to show',
}: {
  items: { name: string; value: number; sub?: string; color?: string }[];
  format: (n: number) => string;
  color?: string;
  max?: number;
  subFormat?: (n: number) => string;
  emptyText?: string;
}) {
  const top = max ?? Math.max(...items.map((i) => Math.abs(i.value)), 1);
  if (!items.length) return <p className="px-1 py-6 text-center text-xs text-fog-500">{emptyText}</p>;
  return (
    <div className="space-y-2.5">
      {items.map((it, i) => {
        const pct = Math.max(0.02, Math.abs(it.value) / top);
        return (
          <div key={it.name} className="group">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate text-fog-300 group-hover:text-fog-100" title={it.name}>
                {it.name}
              </span>
              <span className="tabular shrink-0 font-mono text-fog-100">
                {format(it.value)}
                {it.sub && <span className="ml-1.5 text-fog-500">{it.sub}</span>}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
              <motion.div
                className="h-full rounded-full"
                style={{ background: it.color ?? color }}
                initial={{ width: 0 }}
                animate={{ width: `${pct * 100}%` }}
                transition={{ duration: 0.9, delay: 0.05 + i * 0.045, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            {subFormat && <p className="mt-1 text-[10.5px] text-fog-700">{subFormat(it.value)}</p>}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Donut                                                               */
/* ------------------------------------------------------------------ */

export interface Slice {
  label: string;
  value: number;
  color: string;
}

function polar(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function arcPath(cx: number, cy: number, r: number, start: number, end: number) {
  const [x1, y1] = polar(cx, cy, r, start);
  const [x2, y2] = polar(cx, cy, r, end);
  const large = end - start > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export function Donut({
  slices,
  size = 168,
  thickness = 16,
  centerTop,
  centerBottom,
}: {
  slices: Slice[];
  size?: number;
  thickness?: number;
  centerTop?: string;
  centerBottom?: string;
}) {
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0);
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - thickness / 2 - 2;
  let cursor = 0;
  const arcs = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const angle = total ? (s.value / total) * 360 : 0;
      const a = { ...s, start: cursor, end: cursor + Math.max(angle, 0.5) };
      cursor += angle;
      return a;
    });

  return (
    <div className="flex items-center gap-5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--track)" strokeWidth={thickness} />
        {arcs.map((a, i) => (
          <motion.path
            key={a.label}
            d={arcPath(cx, cy, r, a.start + 1, Math.max(a.end - 1, a.start + 1.5))}
            fill="none"
            stroke={a.color}
            strokeWidth={thickness}
            strokeLinecap="butt"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: 'easeOut' }}
          />
        ))}
        {centerTop && (
          <text x={cx} y={cy - 2} textAnchor="middle" className="fill-fog-100 text-[17px] font-semibold">
            {centerTop}
          </text>
        )}
        {centerBottom && (
          <text x={cx} y={cy + 15} textAnchor="middle" className="fill-fog-500 font-mono text-[10px]">
            {centerBottom}
          </text>
        )}
      </svg>
      <ul className="min-w-0 flex-1 space-y-2">
        {slices.map((s, i) => (
          <motion.li
            key={s.label}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 + i * 0.07 }}
            className="flex items-center justify-between gap-3 text-xs"
          >
            <span className="flex min-w-0 items-center gap-2 text-fog-300">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="tabular shrink-0 font-mono text-fog-100">
              {total ? `${((s.value / total) * 100).toFixed(1)}%` : '—'}
            </span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Storage tank                                                        */
/* ------------------------------------------------------------------ */

export function Tank({
  name,
  capacity,
  qty,
  color,
  unit = 'MT',
  height = 168,
  sub,
}: {
  name: string;
  capacity: number;
  qty: number;
  color: string;
  unit?: string;
  height?: number;
  sub?: string;
}) {
  const [ref, width] = useMeasure<HTMLDivElement>();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fill = Math.max(0, Math.min(1, capacity ? qty / capacity : 0));
  const w = Math.max(width, 120);
  const padX = 8;
  const padT = 8;
  const padB = 8;
  const tankW = Math.min(w - padX * 2, 150);
  const tankH = height - padT - padB;
  const x0 = (w - tankW) / 2;
  const y0 = padT;
  const innerH = tankH - 4;
  const level = innerH * fill;
  const id = `tank-${uid}`;

  // wave path (2 periods, looped by CSS translate)
  const wave = (amp: number, y: number) => {
    const step = tankW / 4;
    let d = `M ${x0} ${y}`;
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      d += ` q ${step / 2} ${dir * amp} ${step} 0`;
    }
    d += ` L ${x0 + tankW * 2} ${y0 + tankH} L ${x0} ${y0 + tankH} Z`;
    return d;
  };

  return (
    <div ref={ref} className="relative w-full">
      {width > 0 && (
        <svg width={w} height={height} className="block">
          <defs>
            <clipPath id={`${id}-clip`}>
              <rect x={x0 + 2} y={y0 + 2} width={tankW - 4} height={innerH} rx={10} />
            </clipPath>
            <linearGradient id={`${id}-grad`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.85" />
              <stop offset="100%" stopColor={color} stopOpacity="0.35" />
            </linearGradient>
          </defs>

          <rect
            x={x0}
            y={y0}
            width={tankW}
            height={tankH}
            rx={12}
            fill="var(--track)"
            stroke="rgba(148,163,184,0.22)"
            strokeWidth={1.2}
          />

          <g clipPath={`url(#${id}-clip)`}>
            <motion.g
              initial={{ y: innerH }}
              animate={{ y: innerH - level }}
              transition={{ type: 'spring', stiffness: 60, damping: 16, delay: 0.15 }}
            >
              <g className="liquid-wave">
                <path d={wave(4, y0 + 2)} fill={color} opacity={0.35} />
                <path d={wave(3, y0 + 4)} fill={`url(#${id}-grad)`} />
              </g>
            </motion.g>
          </g>

          {/* level ticks */}
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={x0 + tankW - 12}
              x2={x0 + tankW - 3}
              y1={y0 + 2 + innerH * (1 - f)}
              y2={y0 + 2 + innerH * (1 - f)}
              stroke="rgba(148,163,184,0.3)"
              strokeWidth={1}
            />
          ))}

          <text x={x0 + tankW / 2} y={y0 + tankH / 2 - 4} textAnchor="middle" className="fill-fog-100 text-[19px] font-semibold">
            {(fill * 100).toFixed(0)}%
          </text>
          <text x={x0 + tankW / 2} y={y0 + tankH / 2 + 14} textAnchor="middle" className="fill-fog-300 font-mono text-[10.5px]">
            {qty.toFixed(1)} / {capacity.toFixed(0)} {unit}
          </text>
        </svg>
      )}
      <div className="mt-1 text-center">
        <p className="text-xs font-medium text-fog-100">{name}</p>
        {sub && <p className="font-mono text-[10.5px] text-fog-500">{sub}</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scatter                                                             */
/* ------------------------------------------------------------------ */

export function Scatter({
  points,
  height = 240,
  xLabel,
  yLabel,
  formatX = (n) => n.toFixed(2),
  formatY = (n) => n.toFixed(2),
}: {
  points: { x: number; y: number; r: number; color: string; label: string }[];
  height?: number;
  xLabel: string;
  yLabel: string;
  formatX?: (n: number) => string;
  formatY?: (n: number) => string;
}) {
  const [ref, width] = useMeasure<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const w = Math.max(width, 240);
  const padL = 46;
  const padR = 14;
  const padT = 12;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = height - padT - padB;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const padX = (maxX - minX) * 0.12 || 0.1;
  const padY = (maxY - minY) * 0.15 || 0.1;
  const x0 = minX - padX;
  const x1 = maxX + padX;
  const y0 = minY - padY;
  const y1 = maxY + padY;
  const sx = (v: number) => padL + ((v - x0) / (x1 - x0 || 1)) * plotW;
  const sy = (v: number) => padT + plotH - ((v - y0) / (y1 - y0 || 1)) * plotH;

  return (
    <div ref={ref} className="relative w-full">
      {width > 0 && (
        <svg width={w} height={height} className="block overflow-visible">
          {[0, 0.5, 1].map((f) => {
            const v = y0 + (y1 - y0) * f;
            const y = sy(v);
            return (
              <g key={f}>
                <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(148,163,184,0.10)" strokeDasharray="3 4" />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" className="fill-fog-700 font-mono text-[10px]">
                  {formatY(v)}
                </text>
              </g>
            );
          })}
          {[0, 0.5, 1].map((f) => {
            const v = x0 + (x1 - x0) * f;
            return (
              <text key={f} x={sx(v)} y={height - 16} textAnchor="middle" className="fill-fog-700 font-mono text-[10px]">
                {formatX(v)}
              </text>
            );
          })}
          <text x={padL + plotW / 2} y={height - 2} textAnchor="middle" className="fill-fog-500 text-[10px]">
            {xLabel}
          </text>
          <text x={12} y={padT + plotH / 2} textAnchor="middle" className="fill-fog-500 text-[10px]" transform={`rotate(-90 12 ${padT + plotH / 2})`}>
            {yLabel}
          </text>
          {points.map((p, i) => (
            <motion.circle
              key={p.label}
              cx={sx(p.x)}
              cy={sy(p.y)}
              r={p.r}
              fill={p.color}
              fillOpacity={hover === i ? 0.95 : 0.55}
              stroke={p.color}
              strokeWidth={1}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1 + i * 0.012, type: 'spring', stiffness: 260, damping: 20 }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              className="cursor-pointer"
            />
          ))}
        </svg>
      )}
      {hover !== null && points[hover] && (
        <div className="pointer-events-none absolute top-2 right-2 rounded-lg border border-white/15 bg-ink-900/95 px-3 py-2 text-xs shadow-xl">
          <p className="font-mono text-[10.5px] text-fog-500">{points[hover].label}</p>
          <p className="tabular mt-1 text-fog-100">
            {xLabel}: {formatX(points[hover].x)}
          </p>
          <p className="tabular text-fog-100">
            {yLabel}: {formatY(points[hover].y)}
          </p>
        </div>
      )}
    </div>
  );
}