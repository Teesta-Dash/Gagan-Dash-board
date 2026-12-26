import type { DebtorRow, MonthKey, Txn } from './types';
import type { TallyMonthRow } from './tally';

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function monthlyTotals<T>(rows: T[], months: MonthKey[], getMonth: (r: T) => string, getValue: (r: T) => number): number[] {
  const map = new Map<string, number>();
  rows.forEach((r) => {
    const m = getMonth(r);
    map.set(m, (map.get(m) ?? 0) + getValue(r));
  });
  return months.map((m) => map.get(m) ?? 0);
}

export function groupSum<T>(rows: T[], keyFn: (r: T) => string, valueFn: (r: T) => number): Map<string, number> {
  const map = new Map<string, number>();
  rows.forEach((r) => {
    const k = keyFn(r);
    if (!k) return;
    map.set(k, (map.get(k) ?? 0) + valueFn(r));
  });
  return map;
}

export function topEntries(map: Map<string, number>, limit = 8): { name: string; value: number }[] {
  return [...map.entries()]
    .filter(([name]) => name && name !== '—')
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, value]) => ({ name, value }));
}

/** Quantity-weighted basic rate (INR/MT) for the given rows. */
export function weightedRate(rows: Txn[]): number | null {
  let qty = 0;
  let value = 0;
  rows.forEach((t) => {
    if (t.qty > 0 && t.basic > 0) {
      qty += t.qty;
      value += t.basic;
    }
  });
  return qty > 0 ? value / qty : null;
}

export function periodFilter<T extends { month: MonthKey }>(rows: T[], period: 'all' | MonthKey): T[] {
  return period === 'all' ? rows : rows.filter((r) => r.month === period);
}

export interface AgingBucket {
  key: string;
  label: string;
  amount: number;
  count: number;
  color: string;
}

export function agingBuckets(debtors: DebtorRow[], asOf: string): AgingBucket[] {
  const defs = [
    { key: 'current', label: 'Not yet due', color: '#34d399' },
    { key: '1-30', label: '1–30 days', color: '#f5b041' },
    { key: '31-60', label: '31–60 days', color: '#fb923c' },
    { key: '60+', label: '60+ days', color: '#fb7185' },
    { key: 'none', label: 'No due date', color: '#6d7f93' },
  ];
  const out: AgingBucket[] = defs.map((d) => ({ ...d, amount: 0, count: 0 }));
  const idx = (k: string) => defs.findIndex((d) => d.key === k);
  debtors.forEach((d) => {
    let key = 'none';
    if (d.overdueDate) {
      const days = Math.round((Date.parse(asOf) - Date.parse(d.overdueDate)) / 86400000);
      key = days <= 0 ? 'current' : days <= 30 ? '1-30' : days <= 60 ? '31-60' : '60+';
    }
    const b = out[idx(key)];
    b.amount += d.overdueAmount;
    b.count += 1;
  });
  return out;
}

export function deltaPct(current: number, previous: number): number | null {
  if (!previous || !isFinite(previous)) return null;
  return (current - previous) / Math.abs(previous);
}

export function pctOf(part: number, whole: number): number {
  return whole ? part / whole : 0;
}
/* ---------------- average rates ---------------- */

export interface RatePoint {
  month: MonthKey;
  rate: number | null;
  qty: number;
  value: number;
}

const pickQty = (r: TallyMonthRow, dir: 'in' | 'out') => (dir === 'out' ? r.outQty : r.inQty);
const pickVal = (r: TallyMonthRow, dir: 'in' | 'out') => (dir === 'out' ? r.outValue : r.inValue);

/**
 * Average rate per month. A month with no movement has no rate — returning 0 there
 * would drag an average down and draw a line through the floor of a chart.
 */
export function monthlyRates(rows: TallyMonthRow[], dir: 'in' | 'out'): RatePoint[] {
  return rows
    .filter((r) => pickQty(r, dir) !== 0 || pickVal(r, dir) !== 0 || r.inQty !== 0 || r.outQty !== 0)
    .map((r) => {
      const qty = pickQty(r, dir);
      const value = pickVal(r, dir);
      return { month: r.month, qty, value, rate: qty > 0 ? value / qty : null };
    });
}

/** Quantity-weighted rate across every month with movement. */
export function fyWeightedRate(rows: TallyMonthRow[], dir: 'in' | 'out'): number | null {
  let qty = 0;
  let value = 0;
  for (const r of rows) {
    qty += pickQty(r, dir);
    value += pickVal(r, dir);
  }
  return qty > 0 ? value / qty : null;
}

/**
 * How far a month's rate sits from its own average, as a FRACTION — pct() multiplies
 * by 100, so returning percentage points here renders 7.7% as 765.9%.
 */
export function indexVsAverage(rate: number | null, average: number | null): number | null {
  if (rate === null || average === null || !average) return null;
  return rate / average - 1;
}

export interface ContinuityRow {
  month: MonthKey;
  label: string;
  openQty: number;
  inQty: number;
  outQty: number;
  closeQty: number;
  closeValue: number;
  expectedQty: number;
  breaks: boolean;
}

/**
 * Walk a stock item month by month, checking opening + inwards − outwards = closing.
 * Negative closings are carried through, not clamped: LABSA closes December at
 * −912.761 MT because the month-end production journal has not been posted, and
 * hiding that would hide the thing worth seeing.
 */
export function continuity(rows: TallyMonthRow[], opening: number): ContinuityRow[] {
  const out: ContinuityRow[] = [];
  let open = opening;
  for (const r of rows) {
    if (r.inQty === 0 && r.outQty === 0 && r.closeQty === open) continue;
    const expectedQty = open + r.inQty - r.outQty;
    out.push({
      month: r.month,
      label: r.label,
      openQty: open,
      inQty: r.inQty,
      outQty: r.outQty,
      closeQty: r.closeQty,
      closeValue: r.closeValue,
      expectedQty,
      breaks: Math.abs(expectedQty - r.closeQty) > 0.002,
    });
    open = r.closeQty;
  }
  return out;
}

export interface PeriodTotals {
  openQty: number;
  inQty: number;
  outQty: number;
  closeQty: number;
  closeValue: number;
  breaks: boolean;
}

/**
 * The same walk for the period as a whole: the opening the period started on, every
 * inward and outward since, and the closing the last month reached.
 */
export function periodTotals(rows: ContinuityRow[]): PeriodTotals | null {
  if (rows.length === 0) return null;
  const last = rows[rows.length - 1];
  const openQty = rows[0].openQty;
  const inQty = rows.reduce((a, r) => a + r.inQty, 0);
  const outQty = rows.reduce((a, r) => a + r.outQty, 0);
  return {
    openQty,
    inQty,
    outQty,
    closeQty: last.closeQty,
    closeValue: last.closeValue,
    breaks: Math.abs(openQty + inQty - outQty - last.closeQty) > 0.002,
  };
}
