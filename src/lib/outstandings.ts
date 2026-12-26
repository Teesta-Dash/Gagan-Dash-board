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
  /** What the invoice was raised for. Larger than `amount` on a part-paid bill. */
  invoiceTotal: number | null;
  bucket: Bucket | null;
}

export interface InvoiceTax {
  taxable: number;
  gst: number;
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
      invoiceTotal: null,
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

const SALES_TAXABLE = ['sales labsa', 'sulphuric acid 75-98%', 'carriage outward-labsa gst', 'insurance outward'];

/** Voucher number -> the taxable value and tax on that invoice, summed over its rows. */
export function invoiceTaxIndex(salesCsv: string, purchaseCsv: string): Map<string, InvoiceTax> {
  const out = new Map<string, InvoiceTax>();

  const add = (text: string, isTaxable: (h: string) => boolean, isGst: (h: string) => boolean) => {
    const rows = parseCsv(text);
    const h = rows.findIndex((r) => clean(r[0]).toLowerCase() === 'date');
    if (h < 0) return;
    const head = rows[h].map((c) => clean(c).toLowerCase());
    const iNo = head.indexOf('voucher no.');
    if (iNo < 0) return;
    const taxCols = head.map((c, i) => (isTaxable(c) ? i : -1)).filter((i) => i >= 0);
    const gstCols = head.map((c, i) => (isGst(c) ? i : -1)).filter((i) => i >= 0);
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i];
      const vno = clean(r[iNo]);
      if (!vno) continue;
      const taxable = taxCols.reduce((a, c) => a + money(r[c]), 0);
      const gst = gstCols.reduce((a, c) => a + money(r[c]), 0);
      if (!taxable && !gst) continue;
      const e = out.get(vno) ?? { taxable: 0, gst: 0 };
      e.taxable += taxable;
      e.gst += gst;
      out.set(vno, e);
    }
  };

  add(salesCsv, (h) => SALES_TAXABLE.includes(h), (h) => h.includes('output'));
  add(
    purchaseCsv,
    (h) => /purchase|barrels|packing|expenses|acid|store|spares/.test(h) && !h.includes('input tax'),
    (h) => h.includes('input tax credit'),
  );
  return out;
}

/** Attach the invoice's split to each bill. Bills with no matching invoice stay null. */
export function applyTaxSplit(bills: BillRow[], index: Map<string, InvoiceTax>): BillRow[] {
  return bills.map((b) => {
    const t = index.get(b.ref);
    if (!t) return b;
    return { ...b, taxable: t.taxable, gst: t.gst, invoiceTotal: t.taxable + t.gst };
  });
}
