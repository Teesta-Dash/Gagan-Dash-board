import { parseCsv } from './csv';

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
  /** The party the voucher was raised on, so a shared reference cannot mis-join. */
  party: string;
  taxable: number;
  gst: number;
  /** Tally's own Gross Total for the voucher. The authority on what was invoiced. */
  gross: number;
  /** Whether taxable + gst adds up to Tally's gross, to the rupee. */
  foots: boolean;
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

/** Tally writes some headers with doubled spaces ("Input  Tax Credit -> SGST"). */
const header = (v: string | undefined) => clean(v).toLowerCase().replace(/\s+/g, ' ');

/** Normalised party name, for comparing a bill's party with the voucher's. */
const sameParty = (a: string, b: string) => {
  const n = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const [x, y] = [n(a), n(b)];
  return x === y || (x.length > 3 && y.length > 3 && (x.includes(y) || y.includes(x)));
};

/** The index key. A reference is unique only within its side of the ledger. */
export const splitKey = (side: BillSide, ref: string) => `${side}|${clean(ref)}`;

/**
 * Voucher reference -> the taxable value, tax and Tally's gross for that invoice.
 * Keyed by side, because the same number is used on both registers, and holding a
 * list per key, because two parties in one register can share a voucher number.
 */
export function invoiceTaxIndex(salesCsv: string, purchaseCsv: string): Map<string, InvoiceTax[]> {
  const out = new Map<string, InvoiceTax[]>();

  const add = (
    text: string,
    side: BillSide,
    partyCol: string,
    isTaxable: (h: string) => boolean,
    isGst: (h: string) => boolean,
  ) => {
    const rows = parseCsv(text);
    const h = rows.findIndex((r) => header(r[0]) === 'date');
    if (h < 0) return;
    const head = rows[h].map(header);
    const iNo = head.indexOf('voucher no.');
    const iParty = head.indexOf(partyCol);
    const iGross = head.indexOf('gross total');
    if (iNo < 0 || iGross < 0) return;
    const taxCols = head.map((c, i) => (isTaxable(c) ? i : -1)).filter((i) => i >= 0);
    const gstCols = head.map((c, i) => (isGst(c) ? i : -1)).filter((i) => i >= 0);
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i];
      const ref = clean(r[iNo]);
      if (!ref) continue;
      const party = iParty >= 0 ? clean(r[iParty]) : '';
      const taxable = taxCols.reduce((a, c) => a + money(r[c]), 0);
      const gst = gstCols.reduce((a, c) => a + money(r[c]), 0);
      const gross = money(r[iGross]);
      if (!taxable && !gst && !gross) continue;
      const key = splitKey(side, ref);
      const list = out.get(key) ?? [];
      // Sum over the voucher's own rows; a different party under the same number
      // is a different voucher and gets its own entry.
      const e = list.find((x) => !party || !x.party || sameParty(x.party, party));
      if (e) {
        e.taxable += taxable;
        e.gst += gst;
        e.gross += gross;
        if (party && !e.party) e.party = party;
      } else {
        list.push({ party, taxable, gst, gross, foots: false });
      }
      out.set(key, list);
    }
  };

  add(salesCsv, 'receivable', 'buyer', (h) => SALES_TAXABLE.includes(h), (h) => h.includes('output'));
  add(
    purchaseCsv,
    'payable',
    'supplier',
    (h) => /purchase|barrels|packing|expenses|acid|store|spares/.test(h) && !/input\s*tax/.test(h),
    (h) => /input\s*tax\s*credit/.test(h),
  );
  for (const list of out.values()) {
    for (const e of list) e.foots = Math.abs(e.taxable + e.gst - e.gross) <= 1;
  }
  return out;
}

/** How many vouchers in the index do not add up to Tally's own gross. */
export function footingBreaks(index: Map<string, InvoiceTax[]>): InvoiceTax[] {
  return [...index.values()].flat().filter((e) => !e.foots);
}

/**
 * Attach the invoice's split to each bill. A bill stays unsplit unless exactly one
 * voucher on its own side of the ledger carries its reference, that voucher was
 * raised on the same party, its taxable and tax add up to Tally's gross, and that gross
 * is at least the outstanding. Anything else would put another party's invoice, or a
 * figure that cannot be this bill's, on screen.
 */
export function applyTaxSplit(bills: BillRow[], index: Map<string, InvoiceTax[]>): BillRow[] {
  return bills.map((b) => {
    const list = index.get(splitKey(b.side, b.ref));
    if (!list || list.length === 0) return b;
    const hit = list.length === 1 && !b.party ? list[0] : list.find((e) => sameParty(e.party, b.party));
    if (!hit || !hit.foots) return b;
    // An outstanding larger than the invoice means the reference covers more than
    // this voucher, so the voucher is not this bill's invoice.
    if (b.amount - hit.gross > 1) return b;
    return { ...b, taxable: hit.taxable, gst: hit.gst, invoiceTotal: hit.gross };
  });
}
