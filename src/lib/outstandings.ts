import { parseCsv } from './tally';

export type BillSide = 'receivable' | 'payable';

/** Which supplier bucket a payable belongs to. Owned here so BillRow can name it. */
export type Bucket = 'lab-acid' | 'other-raw' | 'other' | 'unclassified';

export interface BillRow {
  side: BillSide;
  date: string;
  ref: string;
  party: string;
  voucherType: string;
  amount: number;
  dueOn: string;
  overdueDays: number;
  /** A real trade bill: a Sales voucher owed to us, or a Purchase voucher we owe. */
  isTrade: boolean;
  taxable: number | null;
  gst: number | null;
  bucket: Bucket | null;
}

const clean = (v: string | undefined) => (v ?? '').trim();
const money = (v: string | undefined) => {
  const t = clean(v).replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Tally's outstandings carry every open reference, not only trade bills: a payment
 * entered without being knocked off against its bill stays open here too, on the
 * opposite side from the bill it settles. The voucher type behind each reference is
 * what separates the two.
 */
export function parseBills(text: string, side: BillSide): BillRow[] {
  const rows = parseCsv(text);
  const h = rows.findIndex((r) => clean(r[0]).toLowerCase() === 'date');
  if (h < 0) return [];
  const head = rows[h].map((c) => clean(c).toLowerCase());
  const col = (name: string) => head.indexOf(name.toLowerCase());
  const iRef = col('ref no.');
  const iParty = col('party');
  const iType = col('voucher type');
  const iAmt = col('pending amount');
  const iDue = col('due on');
  const iOver = col('overdue days');
  const tradeType = side === 'receivable' ? 'Sales' : 'Purchase';

  const out: BillRow[] = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    const date = clean(r[0]);
    if (!date) continue;
    const voucherType = clean(r[iType]);
    out.push({
      side,
      date,
      ref: clean(r[iRef]),
      party: clean(r[iParty]),
      voucherType,
      amount: money(r[iAmt]),
      dueOn: clean(r[iDue]),
      overdueDays: Number(clean(r[iOver])) || 0,
      isTrade: voucherType === tradeType,
      taxable: null,
      gst: null,
      bucket: null,
    });
  }
  return out;
}

export function tradeTotal(rows: BillRow[]): number {
  return rows.reduce((a, b) => (b.isTrade ? a + b.amount : a), 0);
}

export function nonTradeByType(rows: BillRow[]): { type: string; count: number; amount: number }[] {
  const by = new Map<string, { type: string; count: number; amount: number }>();
  for (const b of rows) {
    if (b.isTrade) continue;
    const key = b.voucherType || '(none)';
    const e = by.get(key) ?? { type: key, count: 0, amount: 0 };
    e.count += 1;
    e.amount += b.amount;
    by.set(key, e);
  }
  return [...by.values()].sort((a, b) => b.amount - a.amount);
}
