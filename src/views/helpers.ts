import type { DashboardData, MonthKey, Txn } from '../lib/types';
import type { TallyMonthRow } from '../lib/tally';
import { monthLabel } from '../lib/format';
import { weightedRate } from '../lib/analytics';

export interface ViewProps {
  data: DashboardData;
  period: 'all' | MonthKey;
  onSelectPeriod: (p: 'all' | MonthKey) => void;
}

export const qtyOf = (rows: Txn[]) => rows.reduce((a, t) => a + t.qty, 0);
export const valueOf = (rows: Txn[]) => rows.reduce((a, t) => a + t.basic, 0);
export const grossOf = (rows: Txn[]) => rows.reduce((a, t) => a + t.gross, 0);

/* ---------------- Tally monthly summaries ---------------- */

export const tallyMonthly = (data: DashboardData) => data.tally.monthly;

export function sumPick(rows: TallyMonthRow[], period: 'all' | MonthKey, pick: (r: TallyMonthRow) => number): number {
  const scoped = period === 'all' ? rows : rows.filter((r) => r.month === period);
  return scoped.reduce((a, r) => a + pick(r), 0);
}

export function seriesPick(rows: TallyMonthRow[], months: MonthKey[], pick: (r: TallyMonthRow) => number): number[] {
  const map = new Map(rows.map((r) => [r.month, r]));
  return months.map((m) => {
    const r = map.get(m);
    return r ? pick(r) : 0;
  });
}

/** Rate for the active period plus a month-over-month comparison, from the Tally summaries. */
export function tallyRateTrend(rows: TallyMonthRow[], months: MonthKey[], period: 'all' | MonthKey, kind: 'in' | 'out') {
  const qty = (r: TallyMonthRow) => (kind === 'out' ? r.outQty : r.inQty);
  const val = (r: TallyMonthRow) => (kind === 'out' ? r.outValue : r.inValue);
  const rateOf = (m: MonthKey | undefined) => {
    const r = rows.find((x) => x.month === m);
    if (!r || qty(r) <= 0) return null;
    return val(r) / qty(r);
  };
  const idx = period === 'all' ? months.length - 1 : months.indexOf(period);
  const curMonth = months[idx];
  const prevMonth = idx > 0 ? months[idx - 1] : undefined;
  const current = rateOf(curMonth);
  const previous = rateOf(prevMonth);
  return {
    current,
    previous,
    delta: current && previous ? (current - previous) / previous : null,
    label: prevMonth ? `vs ${monthLabel(prevMonth, 'tiny')}` : undefined,
  };
}

/** Weighted rate (INR/MT) for the active period, from the Tally summaries. */
export function tallyRate(rows: TallyMonthRow[], period: 'all' | MonthKey, kind: 'in' | 'out'): number | null {
  const q = sumPick(rows, period, (r) => (kind === 'out' ? r.outQty : r.inQty));
  const v = sumPick(rows, period, (r) => (kind === 'out' ? r.outValue : r.inValue));
  return q > 0 ? v / q : null;
}

/* ---------------- workbook helpers ---------------- */

export function rateTrend(rows: Txn[], months: MonthKey[], period: 'all' | MonthKey) {
  const idx = period === 'all' ? months.length - 1 : months.indexOf(period);
  const curMonth = months[idx];
  const prevMonth = idx > 0 ? months[idx - 1] : null;
  const cur = weightedRate(rows.filter((t) => t.month === curMonth));
  const prev = prevMonth ? weightedRate(rows.filter((t) => t.month === prevMonth)) : null;
  return {
    current: cur,
    previous: prev,
    delta: cur && prev ? (cur - prev) / prev : null,
    label: prevMonth ? `${monthLabel(prevMonth, 'tiny')} → ${monthLabel(curMonth, 'tiny')}` : undefined,
  };
}

export function periodLabel(period: 'all' | MonthKey, months: MonthKey[]): string {
  if (period === 'all') {
    if (!months.length) return 'FY to date';
    return `${monthLabel(months[0], 'tiny')}–${monthLabel(months[months.length - 1], 'tiny')} FY 26-27`;
  }
  return monthLabel(period, 'long');
}