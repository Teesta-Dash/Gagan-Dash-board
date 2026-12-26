/* Tally registers exported from the linked Google Sheet (Sales Register, Purchase Register
   and the four monthly stock summaries). Everything here is parsed from the CSV tabs. */
import type { MonthKey, RegisterId, Txn } from './types';
import { parseCsv } from './csv';
import { applyTaxSplit, footingBreaks, invoiceTaxIndex, parseBills, type BillRow, type Bucket } from './outstandings';
import { applyBuckets, bucketFromRegister } from './supplierBuckets';

export interface TallyMonthRow {
  month: MonthKey;
  label: string;
  inQty: number;
  inValue: number;
  outQty: number;
  outValue: number;
  closeQty: number;
  closeValue: number;
}

export interface TallyMonthly {
  labsa: TallyMonthRow[];
  lab: TallyMonthRow[];
  acid98: TallyMonthRow[];
  acid7598: TallyMonthRow[];
}

export interface TallyBills {
  receivable: BillRow[];
  payable: BillRow[];
  /** Register vouchers whose taxable + GST does not add up to Tally's own gross. */
  unfooted: number;
}

export interface TallyData {
  company: string;
  period: string;
  sales: Txn[];
  purchases: Txn[];
  monthly: TallyMonthly;
  opening: Record<keyof TallyMonthly, { qty: number; value: number }>;
  bills: TallyBills;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n: number) => String(n).padStart(2, '0');


const clean = (v: string | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();

function num(v: string | undefined): number {
  const t = clean(v).replace(/,/g, '');
  if (!t) return 0;
  const n = Number(t);
  return isFinite(n) ? n : 0;
}

/** "25.070 MTS" / "70 Nos" / "1,250.500 MTS" -> 25.07 / 70 / 1250.5 */
function qty(v: string | undefined): number {
  // Strip thousands separators first: without this "1,250.500 MTS" reads as 1.
  const t = clean(v).replace(/,/g, '');
  const m = t.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
}

function parseDate(v: string | undefined): { iso: string; month: MonthKey } | null {
  const m = clean(v).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
  if (!m) return null;
  const mon = MONTHS[m[2].toLowerCase()];
  if (!mon) return null;
  const y = Number(m[3]);
  const year = y < 100 ? 2000 + y : y;
  return { iso: `${year}-${pad(mon)}-${pad(Number(m[1]))}`, month: `${year}-${pad(mon)}` };
}

function headerIndex(rows: string[][]): number {
  return rows.findIndex((r) => clean(r[0]).toLowerCase() === 'date');
}

function colMap(header: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  header.forEach((h, i) => {
    const k = clean(h).toLowerCase();
    if (k) map[k] = i;
  });
  return map;
}

const findCol = (map: Record<string, number>, ...candidates: string[]) => {
  for (const c of candidates) {
    const k = c.toLowerCase();
    if (k in map) return map[k];
  }
  for (const c of candidates) {
    const k = c.toLowerCase();
    const hit = Object.keys(map).find((m) => m.includes(k));
    if (hit) return map[hit];
  }
  return -1;
};

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .replace(/\b(Pvt|Ltd|Mt)\b/g, (m) => m.toUpperCase());
}

const PARTY_ALIASES: Record<string, string> = {
  'aaditya finechem private limited': 'Aaditya Finechem',
  'aaditya finechem pvt. ltd.': 'Aaditya Finechem',
  'yogeshwar finechem private limited': 'Yogeshwar Finechem',
  'rossari biotech limited': 'Rossari Biotech',
  'dhanraj thapar and sons': 'Dhanraj Thapar & Sons',
  'm/s sudhir traders': 'Sudhir Traders',
  'shree shyam soaps & biochem private limited': 'Shree Shyam Soaps & Biochem',
  'shree shyam soaps & biochem pvt ltd.-sales': 'Shree Shyam Soaps & Biochem',
  'nirma limited': 'Nirma Ltd',
  'reliance industries limited': 'Reliance Industries',
  'hindustan zinc limited': 'Hindustan Zinc (HZL)',
  'satyam enterprises': 'Satyam Enterprises',
  'kakani brothers-acid': 'Kakani Brothers',
  'shree sulphurics private limited': 'Shree Sulphurics',
  'apce constructive engineering': 'APCe Constructive Engineering',
  'abhishek chemical & scientific company': 'Abhishek Chemical & Scientific',
  'anil acid & chemicals': 'Anil Acid & Chemicals',
  'teesta agro industries limited': 'Teesta Agro Industries',
  'hgiri international traders': 'Hgiri International Traders',
  'krishna detergents': 'Krishna Detergents',
  'krishna detergent': 'Krishna Detergents',
  'hindustan udyog': 'Hindustan Udyog',
  'nihal chand & sons': 'Nihal Chand & Sons',
  'khurana chemicals': 'Khurana Chemicals',
  'bassi traders': 'Bassi Traders',
  'agarwal finechem private limited': 'Agarwal Finechem',
  'ajmer chemical soap works': 'Ajmer Chemical Soap Works',
  'ajmer chemicals': 'Ajmer Chemical Soap Works',
  'indiana acids & chemicals private limited': 'Indiana Acids & Chemicals',
  'pramod enterprises': 'Pramod Enterprises',
  'aadhar products pvt. ltd.': 'Aadhar Products',
  'sunrakshak agro products private limited': 'Sunrakshak Agro Products',
  'hitkari gram udyog sangh': 'Hitkari Gram Udyog Sangh',
  'rajeev industries': 'Rajeev Industries',
  'bhimani chemicals private limited': 'Bhimani Chemicals',
  'balaji agro chem-raj': 'Balaji Agro Chem',
  'm/s agrawal traders': 'Agrawal Traders',
  't r chemworks': 'T R Chemworks',
  'nakoda trading company-sales': 'Nakoda Trading Co.',
  'yash enterprises': 'Yash Enterprises',
  'kabir alkalies & chemicals (p) ltd.': 'Kabir Alkalies & Chemicals',
  'vikrant chemicals': 'Vikrant Chemicals',
  'inflow chemicals': 'Inflow Chemicals',
  'deep enterprises-ankleshwar': 'Deep Enterprises (Ankleshwar)',
  'hare krishna alum and chemicals': 'Hare Krishna Alum & Chemicals',
  'mewar scientific agencies': 'Mewar Scientific Agencies',
  's.r. enterprises': 'S.R. Enterprises',
  'girivar enterprises': 'Girivar Enterprises',
  'wilson chem corporation': 'Wilson Chem Corporation',
  'mayur traders': 'Mayur Traders',
  'jain industrial corporation': 'Jain Industrial Corporation',
  'navneet chemical': 'Navneet Chemical',
  'colorchem industries ltd.': 'Colorchem Industries',
  'shri hari enterprises': 'Shri Hari Enterprises',
};

const UNIT_SUFFIX = /[-–]\s*(mumbai|gujarat|ahmedabad|jodhpur|jaipur|bhiwadi|bhiwandi|kanpur|railmagra|ankleshwar|sales|agra)\s*$/i;

export function normTallyParty(raw: string): string {
  let s = clean(raw);
  if (!s) return '';
  const direct = PARTY_ALIASES[s.toLowerCase()];
  if (direct) return direct;
  // "Aaditya Finechem Private Limited-Mumbai" and friends share one ledger
  const stripped = s.replace(UNIT_SUFFIX, '').trim();
  if (stripped !== s) {
    const hit = PARTY_ALIASES[stripped.toLowerCase()];
    if (hit) return hit;
    s = stripped;
  }
  return titleCase(s);
}

/* ------------------------------------------------------------------ */
/* Sales register                                                      */
/* ------------------------------------------------------------------ */

export function parseTallySales(text: string): Txn[] {
  const rows = parseCsv(text);
  const hi = headerIndex(rows);
  if (hi < 0) return [];
  const map = colMap(rows[hi]);
  const cDate = 0;
  const cBuyer = findCol(map, 'buyer', 'particulars');
  const cNo = findCol(map, 'voucher no');
  const cDoc = findCol(map, 'despatch doc');
  const cVia = findCol(map, 'despatch through');
  const cDest = findCol(map, 'destination');
  const cQty = findCol(map, 'quantity');
  const cGross = findCol(map, 'gross total');
  const cLabsa = findCol(map, 'sales labsa');
  const cAcid = findCol(map, 'sulphuric acid 75-98');
  const cCarriage = findCol(map, 'carriage outward');
  const cIns = findCol(map, 'insurance outward');

  const out: Txn[] = [];
  let cur: Txn | null = null;
  let curItems: { name: string; qty: number; rate: string }[] = [];

  const flush = () => {
    if (!cur) return;
    const itemQty = curItems.reduce((a, i) => a + i.qty, 0);
    if (itemQty > 0) cur.qty = itemQty;
    const rates = [...new Set(curItems.map((i) => i.rate).filter(Boolean))];
    if (rates.length) cur.remarks = [cur.remarks, `item rate ${rates.join(' / ')}`].filter(Boolean).join(' · ');
    cur.rate = cur.qty > 0 ? cur.basic / cur.qty : null;
    cur.rateSheet = cur.rate;
    out.push(cur);
    cur = null;
    curItems = [];
  };

  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some((c) => clean(c))) continue;
    const first = clean(r[cDate]);
    if (/^grand total/i.test(first)) break;
    const d = parseDate(first);
    if (d) {
      flush();
      const labsa = num(r[cLabsa]);
      const acid = num(r[cAcid]);
      const isLabsa = labsa > 0;
      const basic = isLabsa ? labsa : acid;
      const carriage = num(r[cCarriage]);
      const q = qty(r[cQty]);
      cur = {
        id: `tally-sale-${i + 1}`,
        register: (isLabsa ? 'labsa-sale' : 'spent-sale') as RegisterId,
        sheet: 'Tally · Sales Register',
        row: i + 1,
        month: d.month,
        date: d.iso,
        dateRaw: first,
        dateFixed: false,
        docNo: clean(r[cNo]),
        party: normTallyParty(r[cBuyer]),
        tanker: clean(r[cDoc]),
        transport: clean(r[cVia]),
        qty: q,
        gross: num(r[cGross]),
        grossRaw: num(r[cGross]),
        basic,
        rate: null,
        rateSheet: null,
        gstRate: isLabsa ? 0.18 : 0.05,
        term: carriage > 0 ? 'FOR' : 'EX-PLANT',
        freight: carriage > 0 ? carriage : null,
        freightRate: null,
        paymentTermsDays: null,
        dueDate: null,
        remarks: [clean(r[cDest]) ? `to ${clean(r[cDest])}` : '', num(r[cIns]) ? `insurance ${num(r[cIns])}` : ''].filter(Boolean).join(' · '),
        isReturn: false,
        flags: [],
        item: isLabsa ? 'LABSA 90%' : 'Sulphuric acid 75–98%',
        movement: 'invoice',
      };
      continue;
    }
    if (!cur) continue;
    const name = clean(r[1]);
    if (!name || /^grand total/i.test(name)) continue;
    curItems.push({ name, qty: qty(r[cQty]), rate: clean(r[findCol(map, 'rate')]) });
  }
  flush();
  return out;
}

/* ------------------------------------------------------------------ */
/* Purchase register                                                   */
/* ------------------------------------------------------------------ */

const PURCHASE_LEDGERS: { match: string; register: RegisterId; item: string; gst: number }[] = [
  { match: 'lab purchase', register: 'lab-purchase', item: 'LAB', gst: 0.18 },
  { match: 'sulphuric acid 98', register: 'acid-purchase', item: 'Sulphuric acid 98%', gst: 0.05 },
  { match: 'diluted sulphuric acid', register: 'other-purchase', item: 'Diluted acid 75%', gst: 0.05 },
  { match: 'plastic barrels', register: 'other-purchase', item: 'Plastic barrels 220 L', gst: 0.18 },
  { match: 'store & spares', register: 'other-purchase', item: 'Store & spares', gst: 0.18 },
  { match: 'laboratory', register: 'other-purchase', item: 'Laboratory expenses', gst: 0.18 },
  { match: 'packing expenses', register: 'other-purchase', item: 'Packing expenses', gst: 0.18 },
];

export function parseTallyPurchases(text: string): Txn[] {
  const rows = parseCsv(text);
  const hi = headerIndex(rows);
  if (hi < 0) return [];
  const header = rows[hi];
  const map = colMap(header);
  const cBuyer = findCol(map, 'supplier', 'particulars');
  const cNo = findCol(map, 'voucher no');
  const cDoc = findCol(map, 'receipt doc');
  const cVia = findCol(map, 'despatch through');
  const cQty = findCol(map, 'quantity');
  const cRate = findCol(map, 'rate');
  const cGross = findCol(map, 'gross total');

  // ledger columns start after "Gross Total"
  const ledgerStart = cGross >= 0 ? cGross + 1 : header.length;
  const ledgers: { col: number; name: string; def: (typeof PURCHASE_LEDGERS)[number] | null }[] = [];
  for (let c = ledgerStart; c < header.length; c++) {
    const name = clean(header[c]).toLowerCase();
    if (!name || /tax credit|rounded off/.test(name)) continue;
    const def = PURCHASE_LEDGERS.find((p) => name.includes(p.match)) ?? null;
    ledgers.push({ col: c, name: clean(header[c]), def });
  }

  const out: Txn[] = [];
  let cur: Txn | null = null;
  let curItems: { name: string; qty: number; rate: string }[] = [];

  const flush = () => {
    if (!cur) return;
    const itemQty = curItems.reduce((a, i) => a + i.qty, 0);
    if (itemQty > 0) cur.qty = itemQty;
    const rates = [...new Set(curItems.map((i) => i.rate).filter(Boolean))];
    if (rates.length) cur.remarks = [cur.remarks, `item rate ${rates.join(' / ')}`].filter(Boolean).join(' · ');
    cur.rate = cur.qty > 0 ? cur.basic / cur.qty : null;
    cur.rateSheet = cur.rate;
    out.push(cur);
    cur = null;
    curItems = [];
  };

  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some((c) => clean(c))) continue;
    const first = clean(r[0]);
    if (/^grand total/i.test(first)) break;
    const d = parseDate(first);
    if (d) {
      flush();
      // A voucher can touch more than one ledger column. Attribute it to the largest
      // (taking whichever column came last silently mis-classified such vouchers and
      // dropped the rest of the value), and keep the others in the remarks.
      const hits = ledgers
        .map((l) => ({ ...l, v: num(r[l.col]) }))
        .filter((l) => l.v !== 0)
        .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
      const top = hits[0];
      const value = top ? top.v : 0;
      const def: (typeof PURCHASE_LEDGERS)[number] | null = top ? top.def : null;
      const ledgerName = top ? top.name : '';
      const alsoHit = hits.slice(1).map((l) => `${l.name} ${l.v.toFixed(2)}`);
      const register: RegisterId = def ? (def as (typeof PURCHASE_LEDGERS)[number]).register : 'other-purchase';
      const item = def ? (def as (typeof PURCHASE_LEDGERS)[number]).item : ledgerName || 'Other';
      const gst = def ? (def as (typeof PURCHASE_LEDGERS)[number]).gst : 0.18;
      cur = {
        id: `tally-purchase-${i + 1}`,
        register,
        sheet: 'Tally · Purchase Register',
        row: i + 1,
        month: d.month,
        date: d.iso,
        dateRaw: first,
        dateFixed: false,
        docNo: clean(r[cNo]),
        party: normTallyParty(r[cBuyer]),
        tanker: clean(r[cDoc]),
        transport: clean(r[cVia]),
        qty: qty(r[cQty]),
        gross: num(r[cGross]),
        grossRaw: num(r[cGross]),
        basic: value,
        rate: null,
        rateSheet: null,
        gstRate: gst,
        term: '',
        freight: null,
        freightRate: null,
        paymentTermsDays: null,
        dueDate: null,
        remarks: [ledgerName && !def ? `ledger: ${ledgerName}` : '', alsoHit.length ? `also on ${alsoHit.join(', ')}` : '']
          .filter(Boolean)
          .join(' · '),
        isReturn: false,
        flags: alsoHit.length ? ['multi-ledger'] : [],
        item,
        movement: 'invoice',
      };
      continue;
    }
    if (!cur) continue;
    const name = clean(r[1]);
    if (!name || /^grand total/i.test(name)) continue;
    curItems.push({ name, qty: qty(r[cQty]), rate: clean(r[cRate]) });
  }
  flush();
  return out;
}

/* ------------------------------------------------------------------ */
/* Monthly stock summaries                                             */
/* ------------------------------------------------------------------ */

/** The Indian financial year runs April→March, so January–March of "FY 26-27" are
    calendar 2027. Deriving the year from the end of the period string filed them as
    2026, which collides with April–December of the same FY. */
function fyStartYear(period: string): number {
  const m = period.match(/(\d{1,2})-([A-Za-z]{3})-(\d{2,4})/);
  if (!m) return 2026;
  const mon = MONTHS[m[2].toLowerCase()] ?? 4;
  const y = Number(m[3]);
  const year = y < 100 ? 2000 + y : y;
  return mon >= 4 ? year : year - 1;
}

const monthYear = (fyStart: number, month: number) => (month >= 4 ? fyStart : fyStart + 1);

function parseMonthly(text: string, fyStart: number): { rows: TallyMonthRow[]; opening: { qty: number; value: number } } {
  const rows = parseCsv(text);
  const out: TallyMonthRow[] = [];
  let opening = { qty: 0, value: 0 };
  const start = rows.findIndex((r) => clean(r[0]).toLowerCase() === 'particulars');
  for (let i = Math.max(0, start); i < rows.length; i++) {
    const r = rows[i];
    const label = clean(r[0]);
    if (!label) continue;
    if (/^grand total/i.test(label)) break;
    if (/^opening balance/i.test(label)) {
      opening = { qty: qty(r[5]), value: num(r[6]) };
      continue;
    }
    const mi = MONTH_NAMES.findIndex((m) => m.toLowerCase() === label.toLowerCase());
    if (mi < 0) continue;
    const inQ = qty(r[1]);
    const inV = num(r[2]);
    const outQ = qty(r[3]);
    const outV = num(r[4]);
    if (!inQ && !outQ && !inV && !outV) continue;
    out.push({
      month: `${monthYear(fyStart, mi + 1)}-${pad(mi + 1)}`,
      label,
      inQty: inQ,
      inValue: inV,
      outQty: outQ,
      outValue: outV,
      closeQty: qty(r[5]),
      closeValue: num(r[6]),
    });
  }
  return { rows: out, opening };
}

export function parseTallyMonthly(texts: { labsa: string; lab: string; acid98: string; acid7598: string }): {
  monthly: TallyMonthly;
  opening: TallyData['opening'];
  period: string;
} {
  const first = parseCsv(texts.labsa);
  const period = clean(first.find((r) => /to/i.test(clean(r[1])) && /\d/.test(clean(r[1])))?.[1] ?? '');
  const fyStart = fyStartYear(period);
  const labsa = parseMonthly(texts.labsa, fyStart);
  const lab = parseMonthly(texts.lab, fyStart);
  const acid98 = parseMonthly(texts.acid98, fyStart);
  const acid7598 = parseMonthly(texts.acid7598, fyStart);
  return {
    monthly: { labsa: labsa.rows, lab: lab.rows, acid98: acid98.rows, acid7598: acid7598.rows },
    opening: { labsa: labsa.opening, lab: lab.opening, acid98: acid98.opening, acid7598: acid7598.opening },
    period,
  };
}

export function buildTally(texts: {
  sales: string;
  purchases: string;
  labsa: string;
  lab: string;
  acid98: string;
  acid7598: string;
  billsReceivable?: string;
  billsPayable?: string;
  supplierBuckets?: string;
}): TallyData {
  const monthly = parseTallyMonthly(texts);
  const sales = parseTallySales(texts.sales);
  const purchases = parseTallyPurchases(texts.purchases);
  const company = clean(parseCsv(texts.sales)[0]?.[0] ?? '') || 'Gagan Chemicals Pvt Ltd.';

  const taxIndex = invoiceTaxIndex(texts.sales, texts.purchases);
  /* The override file is hand-edited, so a typo in it must not take the tab down. */
  let overrides: Record<string, Bucket> = {};
  try {
    const parsed = texts.supplierBuckets ? JSON.parse(texts.supplierBuckets) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) overrides = parsed as Record<string, Bucket>;
  } catch {
    overrides = {};
  }
  const buckets = bucketFromRegister(texts.purchases);

  const receivable = applyTaxSplit(parseBills(texts.billsReceivable ?? '', 'receivable'), taxIndex);
  const payable = applyBuckets(applyTaxSplit(parseBills(texts.billsPayable ?? '', 'payable'), taxIndex), buckets, overrides);

  return {
    company,
    period: monthly.period,
    sales,
    purchases,
    monthly: monthly.monthly,
    opening: monthly.opening,
    bills: { receivable, payable, unfooted: footingBreaks(taxIndex).length },
  };
}

export { parseCsv };
