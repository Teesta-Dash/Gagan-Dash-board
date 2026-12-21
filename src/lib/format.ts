const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inrFmt2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function inr(n: number | null | undefined, dp = 0): string {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  return `${sign}₹${(dp ? inrFmt2 : inrFmt).format(Math.abs(n))}`;
}

export function inrCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)} K`;
  return `${sign}₹${Math.round(abs)}`;
}

export function mt(n: number | null | undefined, dp = 1): string {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  return `${n.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp })} MT`;
}

export function mtCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(2)}k MT`;
  return `${n.toFixed(0)} MT`;
}

export function num(n: number | null | undefined, dp = 0): string {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  return n.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

export function pct(n: number | null | undefined, dp = 1): string {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  return `${(n * 100).toFixed(dp)}%`;
}

export function rate(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n) || n === 0) return '—';
  return `₹${inrFmt.format(Math.round(n))}/MT`;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function monthLabel(key: string, style: 'short' | 'long' | 'tiny' = 'short'): string {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  const name = (style === 'long' ? MONTHS_LONG : MONTHS_SHORT)[m - 1];
  if (style === 'tiny') return name.slice(0, 3);
  return `${name} ${String(y).slice(2)}`;
}

export function monthName(key: string): string {
  const [, m] = key.split('-').map(Number);
  return MONTHS_LONG[(m || 1) - 1];
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT[m - 1]} ${y}`;
}

export function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [, m, d] = iso.split('-').map(Number);
  if (!m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT[m - 1]}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(fromIso);
  const b = Date.parse(toIso);
  if (isNaN(a) || isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function bytes(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)} MB`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)} KB`;
  return `${n} B`;
}