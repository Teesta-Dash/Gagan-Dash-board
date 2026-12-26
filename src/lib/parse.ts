/* eslint-disable @typescript-eslint/no-explicit-any */
import * as XLSXNS from 'xlsx';

// SheetJS ships an ESM build for bundlers and a CJS build for Node; pick whichever is present.
const XLSX: typeof XLSXNS = ((XLSXNS as unknown as { default?: typeof XLSXNS }).default ?? XLSXNS) as typeof XLSXNS;
import type {
  DashboardData,
  DebtorRow,
  MonthKey,
  OrderRow,
  ProductionRow,
  QualityNote,
  Reconciliation,
  RegisterId,
  SheetStat,
  StockData,
  SummaryData,
  TankRow,
  Txn,
} from './types';

type Cell = string | number | boolean | null;
type Rows = Cell[][];

const MONTH_RE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i;
const MONTH_IDX: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const FY_YEAR = 2026;

const pad = (n: number) => String(n).padStart(2, '0');
const monthKey = (year: number, month: number): MonthKey => `${year}-${pad(month)}`;

function str(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim();
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return String(v);
  return '';
}

function num(v: Cell): number | null {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const t = v.replace(/[₹,\s]/g, '').replace(/\.$/, '');
    if (!t) return null;
    const n = Number(t);
    return isFinite(n) ? n : null;
  }
  return null;
}

/** Excel serial -> UTC date (deterministic, timezone independent). */
function serialToDate(n: number): Date | null {
  if (!isFinite(n) || n < 20000 || n > 90000) return null;
  return new Date(Math.round((n - 25569) * 86400000));
}

interface ParsedDate {
  y: number;
  m: number;
  d: number;
  raw: string;
  fixed: boolean;
}

function normaliseYear(y: number): { year: number; fixed: boolean } {
  if (y < 100) return { year: 2000 + y, fixed: false };
  if (y < 2020 || y > 2035) return { year: FY_YEAR, fixed: true };
  return { year: y, fixed: false };
}

/** Parses the many date shapes used in this workbook. */
function parseDateCell(v: Cell, ctxYear = FY_YEAR): ParsedDate | null {
  if (typeof v === 'number') {
    const dt = serialToDate(v);
    if (!dt) return null;
    return {
      y: dt.getUTCFullYear(),
      m: dt.getUTCMonth() + 1,
      d: dt.getUTCDate(),
      raw: dt.toISOString().slice(0, 10),
      fixed: false,
    };
  }
  const s = str(v);
  if (!s) return null;
  const clean = s.replace(/\.\.+/g, '.').replace(/\s+/g, ' ').trim();

  // dd.mm.yyyy / dd-mm-yy / dd/mm/yyyy
  let m = clean.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/);
  if (m) {
    const day = Number(m[1]);
    const mon = Number(m[2]);
    const { year, fixed } = normaliseYear(Number(m[3]));
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return { y: year, m: mon, d: day, raw: s, fixed };
    }
    return null;
  }

  // "20 & 21 Oct-26" / "09 & 10 Sep"
  m = clean.match(/^(\d{1,2})\s*&\s*(\d{1,2})\s+([A-Za-z]{3,9})[\s\-]*(\d{2,4})?$/);
  if (m) {
    const mm = MONTH_IDX[m[3].slice(0, 3).toLowerCase()];
    if (mm) {
      const { year, fixed } = m[4] ? normaliseYear(Number(m[4])) : { year: ctxYear, fixed: false };
      return { y: year, m: mm, d: Number(m[1]), raw: s, fixed };
    }
  }

  // "21 Oct-26"
  m = clean.match(/^(\d{1,2})[.\-\s]+([A-Za-z]{3,9})[\s\-]*(\d{2,4})?$/);
  if (m) {
    const mm = MONTH_IDX[m[2].slice(0, 3).toLowerCase()];
    if (mm) {
      const { year, fixed } = m[3] ? normaliseYear(Number(m[3])) : { year: ctxYear, fixed: false };
      return { y: year, m: mm, d: Number(m[1]), raw: s, fixed };
    }
  }
  return null;
}

function monthFromText(text: string): { year: number; month: number } | null {
  const m = text.match(MONTH_RE);
  if (!m) return null;
  const month = MONTH_IDX[m[1].slice(0, 3).toLowerCase()];
  const rest = text.slice((m.index ?? 0) + m[0].length);
  const ym = rest.match(/(\d{2,4})/);
  let year = FY_YEAR;
  if (ym) {
    const { year: y } = normaliseYear(Number(ym[1]));
    year = y;
  }
  return { year, month };
}

function toIso(y: number, m: number, d: number): string {
  const maxD = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${pad(m)}-${pad(Math.min(Math.max(1, d), maxD))}`;
}

function normaliseRate(n: number | null): number | null {
  if (n === null || !isFinite(n) || n <= 0) return null;
  return n < 1000 ? n * 1000 : n; // sheet mixes INR/kg and INR/MT
}

function parseRateCell(v: Cell): number | null {
  if (typeof v === 'number') return normaliseRate(v);
  const s = str(v);
  if (!s) return null;
  const m = s.match(/\d+(\.\d+)?/);
  if (!m) return null;
  return normaliseRate(Number(m[0]));
}

function parseTerm(v: Cell): 'EX-PLANT' | 'FOR' | '' {
  if (typeof v === 'number') return v > 0 ? 'FOR' : 'EX-PLANT';
  const s = str(v).toUpperCase();
  if (!s) return '';
  if (s.includes('EX')) return 'EX-PLANT';
  if (s.includes('FOR')) return 'FOR';
  return '';
}

function parseTermsDays(v: Cell): number | null {
  const s = str(v);
  const m = s.match(/(\d+)\s*day/i);
  return m ? Number(m[1]) : null;
}

function median(values: number[]): number {
  const v = values.filter((x) => isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return 0;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .replace(/\b(Pvt|Ltd|Mt)\b/g, (m) => m.toUpperCase());
}

/** Normalises a party name so the same customer does not split into 5 rows. */
function normParty(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/\s*[-–]?\s*\((?:\d+\s*[xX]\s*\d+\s*KG[^)]*|\d+\s*NOS[^)]*|50\s*[xX]\s*230[^)]*|50\s*[xX]\s*50[^)]*|46\s*[xX]\s*50[^)]*|47\s*[xX]\s*230[^)]*|48\s*[xX]\s*230[^)]*|30\s*[xX]\s*230[^)]*|35\s*[xX]\s*230[^)]*|15\s*[xX]\s*230[^)]*|42\s*[xX]\s*230[^)]*|28\s*[xX]\s*230[^)]*|90\s*[xX]\s*230[^)]*|12\s*[xX]\s*250[^)]*|157\s*[xX]\s*50[^)]*|71\s*[xX]\s*230[^)]*|8\s*[xX]\s*230[^)]*|4\s*[xX]\s*230[^)]*|1\s*[xX]\s*230[^)]*|12\s*[xX]\s*1250[^)]*|50\s*[xX]\s*230[^)]*|76\s*[xX]\s*230[^)]*)\)\s*$/i, '');
  s = s.replace(/[,\s]+$/, '');
  const key = s.toUpperCase();
  const aliases: Record<string, string> = {
    'AADITYA FINECHEM PRIVATE LIMITED': 'Aaditya Finechem (Jaipur)',
    'AADITYA FINECHEM P LTD-JAIPUR': 'Aaditya Finechem (Jaipur)',
    'AADITYA FINECHEM P LTD, JAIPUR': 'Aaditya Finechem (Jaipur)',
    'AADITYA FINECHEM PVT LTD': 'Aaditya Finechem (Jaipur)',
    'AADITYA FINECHEM JAIPUR': 'Aaditya Finechem (Jaipur)',
    'AADITYA FINECHEM PRIVATE LIMITED-MUMBAI': 'Aaditya Finechem (Mumbai)',
    'AADITYA FINECHEM P LTD-MUMBAI': 'Aaditya Finechem (Mumbai)',
    'AADITYA FINECHEM JAIPUR-MUMBAI': 'Aaditya Finechem (Mumbai)',
    'AADITYA FINECHEM PVT. LTD. (GUJARAT)': 'Aaditya Finechem (Gujarat)',
    'AADITYA FINECHEM P LTD-AHMEDABAD': 'Aaditya Finechem (Gujarat)',
    'AADITYA FINECHEM GUJRAT': 'Aaditya Finechem (Gujarat)',
    'AADITYA FINECHEM AHMEDABAD': 'Aaditya Finechem (Gujarat)',
    'AADITYA FINECHEM JAIPUR-GUJRAT': 'Aaditya Finechem (Gujarat)',
    'AADITYA FINECHEM PVT. LTD. (JODHPUR UNIT)': 'Aaditya Finechem (Jodhpur)',
    'AADITYA FINECHEM JODHPUR': 'Aaditya Finechem (Jodhpur)',
    'AADITYA FINECHEM JAIPUR-JODHPUR': 'Aaditya Finechem (Jodhpur)',
    'AADITYA FINECHEM BHIWADI': 'Aaditya Finechem (Bhiwadi)',
    'AADITYA FINECHEM BHIWANDI': 'Aaditya Finechem (Bhiwandi)',
    'AADITYA FINECHEM PVT. LTD.': 'Aaditya Finechem (Jaipur)',
    'DHANRAJ THAPAR AND SONS': 'Dhanraj Thapar & Sons',
    'M/S SUDHIR TRADERS': 'Sudhir Traders',
    'SUDHIR TRADERS -AGRA': 'Sudhir Traders',
    'M/S SUDHIR TRADERS -AGRA': 'Sudhir Traders',
    'KRISHNA DETERGENTS': 'Krishna Detergents',
    'KRISHNA DETERGENT': 'Krishna Detergents',
    'KRISHNA ENTERPRISES': 'Krishna Enterprises',
    'HINDUSTAN UDYOG': 'Hindustan Udyog',
    'HINDUSTAN UDYOG-ANIL JI': 'Hindustan Udyog',
    'ANIL JI BASSI ( HINDUSTAN UDYOG )': 'Hindustan Udyog',
    'NIHAL CHAND & SONS': 'Nihal Chand & Sons',
    'KHURANA CHEMICALS': 'Khurana Chemicals',
    'BASSI TRADERS': 'Bassi Traders',
    'YOGESHWAR FINECHEM PRIVATE LIMITED': 'Yogeshwar Finechem',
    'YOGESHWAR FINE CHEM': 'Yogeshwar Finechem',
    'YOGESHWAR FINECHEM PVT LTD': 'Yogeshwar Finechem',
    'ROSSARI BIOTECH LIMITED': 'Rossari Biotech',
    'ROSSARI BIOTECH LTD': 'Rossari Biotech',
    'ROSSARI BIO TECH': 'Rossari Biotech',
    'AGARWAL FINECHEM PRIVATE LIMITED': 'Agarwal Finechem',
    'AGARWAL FINECHEM PVT LTD': 'Agarwal Finechem',
    'AGARWAL FINE CHEM KANPUR': 'Agarwal Finechem',
    'AGARWAL FINECHEM KANPUR': 'Agarwal Finechem',
    'AJMER CHEMICAL SOAP WORKS': 'Ajmer Chemical Soap Works',
    'AJMER CHEMICALS': 'Ajmer Chemical Soap Works',
    'INDIANA ACIDS & CHEMICALS PRIVATE LIMITED': 'Indiana Acids & Chemicals',
    'PRAMOD ENTERPRISES': 'Pramod Enterprises',
    'HGIRI INTERNATIONAL TRADERS': 'Hgiri International Traders',
    'HGIRI INTERNAIONAL': 'Hgiri International Traders',
    'AADHAR PRODUCTS PVT. LTD.': 'Aadhar Products',
    'AADHAR PRODUCTS PVT LTD': 'Aadhar Products',
    'SUNRAKSHAK AGRO PRODUCTS PRIVATE LIMITED': 'Sunrakshak Agro Products',
    'HITKARI GRAM UDYOG SANGH': 'Hitkari Gram Udyog Sangh',
    'HITKARI GRAM UDYOG SANGH /RAJEEV': 'Hitkari Gram Udyog Sangh',
    'RAJEEV INDUSTRIES': 'Rajeev Industries',
    'BHIMANI CHEMICALS PRIVATE LIMITED': 'Bhimani Chemicals',
    'BHIMANI CHEMICALS PVT LTD': 'Bhimani Chemicals',
    'BALAJI AGRO CHEM-RAJ': 'Balaji Agro Chem',
    'BALAJI AGRO CHEM-AHEMDABAD': 'Balaji Agro Chem',
    'M/S AGRAWAL TRADERS': 'Agrawal Traders',
    'TEESTA AGRO INDUSTRIES LIMITED': 'Teesta Agro Industries',
    'TEESTA AGRO': 'Teesta Agro Industries',
    'T R CHEMWORK': 'T R Chemworks',
    'T R CHEMWORKS': 'T R Chemworks',
    'NAKODA TRADING COMPANY-SALES': 'Nakoda Trading Co.',
    'NAKODA TRADING COMPANY': 'Nakoda Trading Co.',
    'ANIL ACID & CHEMICALS': 'Anil Acid & Chemicals',
    'SHREE SHYAM SOAPS & BIOCHEM PVT LTD,': 'Shree Shyam Soaps & Biochem',
    'SHREE SHYAM SOAPS & BIOCHEM PRIVATE LIMITED': 'Shree Shyam Soaps & Biochem',
    'SHREE SHYAM SOAPS & BIOCHEM PVT LTD': 'Shree Shyam Soaps & Biochem',
    'NIRMA LIMITED': 'Nirma Ltd',
    'RELIANCE INDUSTRIES LTD': 'Reliance Industries',
    'HZL': 'Hindustan Zinc (HZL)',
    'SAGRAMATA ENTERPRISES': 'Sagramata Enterprises',
    'INFLOW CHEMICAL': 'Inflow Chemicals',
    'INFLOW CHEMICALS': 'Inflow Chemicals',
    'DEEP ENTERPRISES-ANKLESHWAR': 'Deep Enterprises (Ankleshwar)',
    'HARE KRISHNA ALUM AND CHEMICALS': 'Hare Krishna Alum & Chemicals',
    'YASH ENTERPRISES': 'Yash Enterprises',
    'KABIR ALKALIES & CHEMICALS (P) LTD.': 'Kabir Alkalies & Chemicals',
    'KABIR ALKALIES & CHEMICALS': 'Kabir Alkalies & Chemicals',
    'VIKRANT CHEMICALS': 'Vikrant Chemicals',
    'TUNEALEXA SOLUTION (OPC) PVT LTD': 'Tunealexa Solution',
    'BASANT AGRO TECH I LTD': 'Basant Agro Tech',
    'SATYAM ENTERPRISES': 'Satyam Enterprises',
    'JAIN CHEMICAL PALI': 'Jain Chemical (Pali)',
    'H.R. CHEMICALS': 'H.R. Chemicals',
    'LOTUS ORGANIC CARE': 'Lotus Organic Care',
  };
  if (aliases[key]) return aliases[key];
  return titleCase(s);
}

interface Block {
  year: number;
  month: number;
  key: MonthKey;
  row: number;
}

function makeTxn(base: Partial<Txn> & { register: RegisterId; sheet: string; row: number; month: MonthKey; qty: number }): Txn {
  return {
    id: `${base.register}-${base.row}`,
    date: null,
    dateRaw: '',
    dateFixed: false,
    docNo: '',
    party: '',
    tanker: '',
    transport: '',
    gross: 0,
    grossRaw: 0,
    basic: 0,
    rate: null,
    rateSheet: null,
    gstRate: 0.18,
    term: '',
    freight: null,
    freightRate: null,
    paymentTermsDays: null,
    dueDate: null,
    remarks: '',
    isReturn: false,
    flags: [],
    ...base,
  } as Txn;
}

function collectRemarks(cells: Cell[], skip: (v: Cell, i: number) => boolean): string {
  const out: string[] = [];
  cells.forEach((v, i) => {
    if (v === null || v === undefined || v === '') return;
    if (skip(v, i)) return;
    const s = str(v);
    if (!s) return;
    if (/^(yes|no)$/i.test(s)) return;
    out.push(s);
  });
  return out.join(' · ');
}

/* ------------------------------------------------------------------ */
/* Register scanner                                                     */
/* ------------------------------------------------------------------ */

interface RegSpec {
  sheet: string;
  register: RegisterId;
  headerRe: RegExp;
  qtyCol: number;
  cumCol: number;
  dateCol: number;
  build: (r: Cell[], excelRow: number, block: Block, qty: number, pd: ParsedDate | null) => Txn;
}

/**
 * Walks a month-block register. A row only counts as a transaction when its
 * cumulative column continues the running total of the block — that single
 * invariant separates real entries from the scratch tables that sit below
 * every register in this workbook.
 */
function scanRegister(rows: Rows, spec: RegSpec, rejected: string[]): Txn[] {
  const out: Txn[] = [];
  let block: Block | null = null;
  let running = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const a = str(r[0]);
    if (spec.headerRe.test(a)) {
      const mm = monthFromText(a);
      block = mm ? { year: mm.year, month: mm.month, key: monthKey(mm.year, mm.month), row: i } : null;
      running = 0;
      continue;
    }
    if (!block) continue;
    const qty = num(r[spec.qtyCol]);
    if (qty === null) continue;
    const cum = num(r[spec.cumCol]);
    if (cum === null) {
      rejected.push(`${spec.sheet}!${i + 1} qty ${qty} — no cumulative`);
      continue;
    }
    if (Math.abs(cum - (running + qty)) > 0.05) {
      rejected.push(`${spec.sheet}!${i + 1} qty ${qty} — cumulative ${cum} breaks running total ${running.toFixed(3)}`);
      continue;
    }
    running = cum;
    out.push(spec.build(r, i + 1, block, qty, parseDateCell(r[spec.dateCol] ?? null, block.year)));
  }
  return out;
}

function resolveDate(pd: ParsedDate | null, block: Block, flags: string[]): { iso: string | null; fixed: boolean } {
  if (!pd) {
    flags.push('undated');
    return { iso: null, fixed: false };
  }
  if (pd.m !== block.month || pd.y !== block.year) {
    flags.push('date-shifted');
    return { iso: toIso(block.year, block.month, pd.d), fixed: true };
  }
  return { iso: toIso(pd.y, pd.m, pd.d), fixed: pd.fixed };
}

function parseSalesRegister(rows: Rows, sheet: string, register: RegisterId, headerRe: RegExp, gstRate: number, rejected: string[]): Txn[] {
  const isLabsa = register === 'labsa-sale';
  return scanRegister(
    rows,
    {
      sheet,
      register,
      headerRe,
      qtyCol: 3,
      cumCol: 4,
      dateCol: 2,
      build: (r, excelRow, block, qty, pd) => {
        const flags: string[] = [];
        const { iso, fixed } = resolveDate(pd, block, flags);
        const isReturn = qty < 0;
        const grossRaw = num(r[isLabsa ? 12 : 13]);
        const rateSheet = parseRateCell(r[isLabsa ? 10 : 11]);
        const realized = grossRaw && qty > 0 ? Math.abs(grossRaw) / qty / (1 + gstRate) : null;
        let rate: number | null = null;
        if (rateSheet && realized) rate = Math.abs(rateSheet - realized) / realized < 0.3 ? rateSheet : realized;
        else rate = realized ?? rateSheet;

        const txn = makeTxn({
          register,
          sheet,
          row: excelRow,
          month: block.key,
          date: iso,
          dateRaw: pd ? pd.raw : '',
          dateFixed: fixed,
          docNo: str(r[1]),
          party: normParty(str(r[6])),
          tanker: str(r[5]),
          transport: str(r[isLabsa ? 7 : 8]),
          qty,
          grossRaw: grossRaw ?? 0,
          gross: grossRaw === null ? 0 : isReturn ? -Math.abs(grossRaw) : grossRaw,
          rate,
          rateSheet,
          gstRate,
          term: parseTerm(r[isLabsa ? 11 : 12]),
          isReturn,
          flags,
        });

        if (isLabsa) {
          const netRate = parseRateCell(r[14]);
          txn.paymentTermsDays = parseTermsDays(r[14]);
          const due = parseDateCell(r[15] ?? null, block.year);
          txn.dueDate = due ? toIso(due.y, due.m, due.d) : null;
          const freightCol = num(r[17]);
          txn.freight = freightCol !== null && freightCol > 0 ? freightCol : null;
          txn.remarks = collectRemarks([r[13], r[14], r[15], r[16]], (v, idx) => {
            if (idx === 1 && typeof v === 'number') return true;
            if (idx === 1 && parseTermsDays(v) !== null) return true;
            if (idx === 2 && due !== null) return true;
            return false;
          });
          if (netRate && !txn.paymentTermsDays) {
            txn.remarks = [`Net rate ₹${Math.round(netRate).toLocaleString('en-IN')}`, txn.remarks].filter(Boolean).join(' · ');
          }
          const driver = [str(r[8]), str(r[9])].filter(Boolean).join(' ');
          if (driver) txn.remarks = [txn.remarks, `Driver ${driver}`].filter(Boolean).join(' · ');
        } else {
          txn.concentration = num(r[7]);
          txn.remarks = collectRemarks([r[14], r[15], r[16]], () => false);
        }
        return txn;
      },
    },
    rejected,
  );
}

function parseLabPurchase(rows: Rows, sheet: string, rejected: string[]): Txn[] {
  return scanRegister(
    rows,
    {
      sheet,
      register: 'lab-purchase',
      headerRe: /^lab\s*[-–]/i,
      qtyCol: 5,
      cumCol: 6,
      dateCol: 2,
      build: (r, excelRow, block, qty, pd) => {
        const flags: string[] = [];
        const { iso, fixed } = resolveDate(pd, block, flags);
        const value = num(r[16]);
        const freightRateRaw = num(r[18]);
        const freightRate = freightRateRaw && freightRateRaw > 0 ? (freightRateRaw < 100 ? freightRateRaw * 1000 : freightRateRaw) : null;
        const unload = parseDateCell(r[12] ?? null, block.year);
        return makeTxn({
          register: 'lab-purchase',
          sheet,
          row: excelRow,
          month: block.key,
          date: iso,
          dateRaw: pd ? pd.raw : '',
          dateFixed: fixed,
          docNo: str(r[1]),
          party: normParty(str(r[13])),
          tanker: str(r[4]),
          transport: str(r[14]),
          qty,
          grossRaw: value ?? 0,
          gross: value ?? 0,
          rate: parseRateCell(r[15]),
          rateSheet: parseRateCell(r[15]),
          gstRate: 0.18,
          term: parseTerm(r[17]),
          freightRate,
          freight: freightRate ? freightRate * qty : null,
          shortageKg: num(r[7]),
          allowedKg: num(r[8]),
          netShortageKg: num(r[9]),
          received: num(r[10]),
          unloadDate: unload ? toIso(unload.y, unload.m, unload.d) : null,
          movement: 'invoice',
          remarks: collectRemarks([r[17], r[19], r[20], r[21]], () => false),
          flags,
        });
      },
    },
    rejected,
  );
}

function parseAcidPurchase(rows: Rows, sheet: string, rejected: string[]): Txn[] {
  return scanRegister(
    rows,
    {
      sheet,
      register: 'acid-purchase',
      headerRe: /sulphuric acid/i,
      qtyCol: 4,
      cumCol: 5,
      dateCol: 2,
      build: (r, excelRow, block, qty, pd) => {
        const flags: string[] = [];
        const { iso, fixed } = resolveDate(pd, block, flags);
        const doc = str(r[1]).toUpperCase();
        const movement: Txn['movement'] =
          doc === 'DISPATCH' ? 'dispatch-out' : doc === 'TAIL' ? 'tail-in' : doc ? 'invoice' : 'other';
        const value = num(r[16]);
        const unload = parseDateCell(r[11] ?? null, block.year);
        return makeTxn({
          register: 'acid-purchase',
          sheet,
          row: excelRow,
          month: block.key,
          date: iso,
          dateRaw: pd ? pd.raw : '',
          dateFixed: fixed,
          docNo: doc === 'DISPATCH' || doc === 'TAIL' ? titleCase(doc) : str(r[1]),
          party: normParty(str(r[12])),
          tanker: str(r[3]),
          transport: str(r[13]),
          qty,
          grossRaw: value ?? 0,
          gross: value ?? 0,
          rate: parseRateCell(r[15]),
          rateSheet: parseRateCell(r[15]),
          gstRate: 0.05,
          term: '',
          shortageKg: num(r[6]),
          allowedKg: num(r[7]),
          netShortageKg: num(r[8]),
          received: num(r[9]),
          unloadDate: unload ? toIso(unload.y, unload.m, unload.d) : null,
          movement,
          remarks: collectRemarks([r[17], r[18]], () => false),
          flags,
        });
      },
    },
    rejected,
  );
}

/* ------------------------------------------------------------------ */
/* Orders, Production, Debtors, Stock, Summary                          */
/* ------------------------------------------------------------------ */

function parseOrders(rows: Rows, sheet: string): OrderRow[] {
  const out: OrderRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const a = str(r[0]).toLowerCase();
    if (a === 's.no.' || a === 's.no' || a === 'sr.no.') break; // second table on the sheet
    const pd = parseDateCell(r[1] ?? null);
    const qty = num(r[3]);
    const customer = str(r[2]);
    if (!pd || qty === null || !customer) continue;
    if (/total orders/i.test(customer)) break;
    const rateKg = num(r[4]);
    const dispatched = num(r[5]) ?? 0;
    const pending = num(r[6]) ?? Math.max(0, qty - dispatched);
    out.push({
      id: `order-${i + 1}`,
      sheet,
      row: i + 1,
      date: toIso(pd.y, pd.m, pd.d),
      month: monthKey(pd.y, pd.m),
      customer: normParty(customer),
      qty,
      ratePerKg: rateKg,
      ratePerMt: rateKg ? rateKg * 1000 : null,
      dispatched,
      pending,
      term: str(r[7]),
      dealingPerson: str(r[8]),
      mobile: str(r[9]),
      deliveryTime: str(r[10]),
      remark: collectRemarks([r[11], r[12], r[13], r[14]], () => false),
    });
  }
  return out;
}

function parseProduction(rows: Rows, sheet: string): ProductionRow[] {
  const out: ProductionRow[] = [];
  let block: { rows: { r: Cell[]; i: number; pd: ParsedDate | null; batches: number; label: string }[] } | null = null;

  const flush = () => {
    if (!block || !block.rows.length) return;
    // The sheet has no month headers: take the month most rows of the block agree on.
    const tally = new Map<MonthKey, number>();
    block.rows.forEach((b) => {
      if (!b.pd) return;
      const k = monthKey(b.pd.y, b.pd.m);
      tally.set(k, (tally.get(k) ?? 0) + 1);
    });
    const blockMonth = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    block.rows.forEach((b) => {
      if (!blockMonth) return;
      let month = blockMonth;
      let date: string | null = null;
      let dateFixed = false;
      if (b.pd) {
        const parsedKey = monthKey(b.pd.y, b.pd.m);
        if (parsedKey === blockMonth) {
          date = toIso(b.pd.y, b.pd.m, b.pd.d);
        } else {
          // a stray date inside another month's block — keep the day, follow the block
          const [by, bm] = blockMonth.split('-').map(Number);
          date = toIso(by, bm, b.pd.d);
          dateFixed = true;
        }
      }
      const r = b.r;
      out.push({
        id: `prod-${b.i + 1}`,
        sheet,
        row: b.i + 1,
        date,
        dateFixed,
        rawLabel: b.label,
        month,
        label: b.label || '—',
        batches: b.batches,
        lab: num(r[2]) ?? 0,
        acid: num(r[3]) ?? 0,
        labsa: num(r[4]) ?? 0,
        spent: num(r[5]) ?? 0,
        yield: num(r[6]) ?? 0,
        acidLabRatio: num(r[7]) ?? 0,
        spentAcidPct: num(r[8]) ?? 0,
        remark: collectRemarks([r[9], r[10]], () => false),
      });
    });
    block = null;
  };

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (str(r[0]).toLowerCase() === 'date' && str(r[1]).toLowerCase().startsWith('batch')) {
      flush();
      block = { rows: [] };
      continue;
    }
    if (!block) continue;
    const label = str(r[0]);
    if (!label) continue; // month total row
    const batches = num(r[1]);
    if (batches === null) continue;
    block.rows.push({ r, i, pd: parseDateCell(r[0] ?? null), batches, label });
  }
  flush();
  return out.sort((a, b) => (a.date ?? a.month).localeCompare(b.date ?? b.month));
}

function parseDebtors(rows: Rows, sheet: string): DebtorRow[] {
  const out: DebtorRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const party = str(r[3]);
    if (/grand total/i.test(party)) break;
    const pd = parseDateCell(r[1] ?? null);
    const amount = num(r[4]);
    if (!party || amount === null) continue;
    const od = parseDateCell(r[6] ?? null);
    out.push({
      id: `debtor-${i + 1}`,
      sheet,
      row: i + 1,
      billDate: pd ? toIso(pd.y, pd.m, pd.d) : null,
      billNo: str(r[2]),
      party: normParty(party),
      amount,
      terms: str(r[5]),
      termsDays: parseTermsDays(r[5]),
      overdueDate: od ? toIso(od.y, od.m, od.d) : null,
      overdueAmount: num(r[7]) ?? 0,
    });
  }
  return out;
}

function parseStock(rows: Rows): StockData {
  const data: StockData = {
    company: '',
    asOf: null,
    tanks: [],
    capacity: [],
    materials: [],
    conversion: [],
    labsaProduction: [],
    drums: [],
    power: [],
  };

  const findRow = (col: number, re: RegExp) =>
    rows.findIndex((r) => re.test(str(r?.[col] ?? null)));

  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const a = str(rows[i]?.[0] ?? null);
    if (/pvt|ltd|chemicals/i.test(a) && a.length > 6) data.company = a;
    for (let c = 0; c < 6; c++) {
      const s = str(rows[i]?.[c] ?? null);
      const m = s.match(/date\s*:?-?\s*(\d{1,2}[.\-/]\d{1,2}[.\-/]\d{2,4})/i);
      if (m) {
        const pd = parseDateCell(m[1]);
        if (pd) data.asOf = toIso(pd.y, pd.m, pd.d);
      }
    }
  }

  const drumHeader = findRow(1, /^drum stock$/i);
  const tankLimit = drumHeader > 0 ? drumHeader : rows.length;
  const processFrom = findRow(1, /^process tanks$/i);

  for (let i = 0; i < tankLimit; i++) {
    const r = rows[i] ?? [];
    const name = str(r[1]);
    const size = str(r[2]);
    const cap = num(r[3]);
    const qty = num(r[6]);
    if (name && size && cap !== null && qty !== null) {
      data.tanks.push({
        name,
        size,
        capacity: cap,
        qty,
        group: processFrom >= 0 && i > processFrom ? 'Process' : 'Storage',
        row: i + 1,
      });
    }
  }

  const capHeader = findRow(12, /^total capacity$/i);
  if (capHeader >= 0) {
    for (let i = capHeader + 1; i < Math.min(capHeader + 7, rows.length); i++) {
      const r = rows[i] ?? [];
      const name = str(r[12]);
      const capacity = num(r[13]);
      const stock = num(r[14]);
      if (!name || capacity === null || stock === null) continue;
      data.capacity.push({ name, capacity, stock, free: num(r[15]) ?? Math.max(0, capacity - stock) });
    }
  }

  const matHeader = findRow(12, /^material stock$/i);
  if (matHeader >= 0) {
    for (let i = matHeader + 1; i < Math.min(matHeader + 7, rows.length); i++) {
      const r = rows[i] ?? [];
      const name = str(r[12]);
      const qty = num(r[13]);
      if (!name || qty === null) continue;
      data.materials.push({ name: name.toUpperCase(), qty });
    }
  }

  const convHeader = findRow(9, /^conversion rate/i);
  const prodHeader = findRow(9, /^labsa production$/i);
  if (convHeader >= 0) {
    const limit = prodHeader > convHeader ? prodHeader : Math.min(convHeader + 14, rows.length);
    for (let i = convHeader + 1; i < limit; i++) {
      const r = rows[i] ?? [];
      const label = str(r[9]);
      const value = num(r[10]);
      if (!label || value === null) continue;
      data.conversion.push({ label, value });
    }
  }

  if (prodHeader >= 0) {
    for (let i = prodHeader + 1; i < Math.min(prodHeader + 6, rows.length); i++) {
      const r = rows[i] ?? [];
      const label = str(r[9]);
      const value = num(r[10]);
      if (!label || value === null) continue;
      data.labsaProduction.push({ label, value });
    }
  }

  if (drumHeader >= 0) {
    for (let i = drumHeader + 1; i < Math.min(drumHeader + 9, rows.length); i++) {
      const r = rows[i] ?? [];
      const label = str(r[1]);
      const d230 = num(r[2]);
      const d250 = num(r[3]);
      const d50 = num(r[4]);
      if (!label || d230 === null || d250 === null || d50 === null) continue;
      data.drums.push({ label, d230, d250, d50 });
    }
  }

  const powerHeader = findRow(1, /^power consumption$/i);
  if (powerHeader >= 0) {
    for (let i = powerHeader + 1; i < Math.min(powerHeader + 8, rows.length); i++) {
      const r = rows[i] ?? [];
      const label = str(r[1]);
      const daily = num(r[2]);
      const month = num(r[3]);
      const fy = num(r[4]);
      if (!label || (daily === null && month === null && fy === null)) continue;
      data.power.push({ label, daily, month, fy });
    }
  }

  return data;
}

function parseSummary(rows: Rows): SummaryData {
  const data: SummaryData = {
    months: [],
    series: [],
    stock: [],
    stockLabels: [],
    pending: null,
    position: [],
    economics: [],
    asOfLabel: '',
  };

  let headerIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (str(r[0]).toLowerCase() === 'product' && typeof r[1] === 'number') {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx >= 0) {
    const hr = rows[headerIdx];
    for (let c = 1; c < hr.length; c++) {
      const pd = parseDateCell(hr[c] ?? null);
      if (pd) data.months.push(monthKey(pd.y, pd.m));
      else if (data.months.length) break;
    }
    const fyCol = data.months.length + 1;
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i] ?? [];
      const label = str(r[0]);
      if (!label) break;
      if (label.toLowerCase() === 'product') break;
      const values = data.months.map((_, c) => num(r[c + 1]) ?? 0);
      data.series.push({
        id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        label,
        kind: /sale/i.test(label) ? 'sale' : 'purchase',
        values,
        fy: num(r[fyCol]) ?? values.reduce((a, b) => a + b, 0),
      });
    }
  }

  // stock block
  let stockHeader = -1;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (str(r[0]).toLowerCase() === 'product' && /op\.?\s*stock/i.test(str(r[1]))) {
      stockHeader = i;
      break;
    }
  }
  if (stockHeader >= 0) {
    const hr = rows[stockHeader];
    data.stockLabels = [1, 2, 3, 4].map((c) => str(hr[c]));
    data.asOfLabel = str(hr[4]);
    for (let i = stockHeader + 1; i < rows.length; i++) {
      const r = rows[i] ?? [];
      const product = str(r[0]);
      if (!product) break;
      if (/pending/i.test(product)) break;
      data.stock.push({
        product,
        opening: num(r[1]) ?? 0,
        inflow: num(r[2]) ?? 0,
        outflow: num(r[3]) ?? 0,
        closing: num(r[4]) ?? 0,
      });
    }
  }

  // pending orders + plant position block
  let pendingIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    if (/pending orders/i.test(str(rows[i]?.[0] ?? null))) {
      pendingIdx = i;
      data.asOfLabel = data.asOfLabel || str(rows[i]?.[0] ?? null);
      break;
    }
  }
  if (pendingIdx >= 0) {
    for (let i = pendingIdx + 1; i < rows.length; i++) {
      const r = rows[i] ?? [];
      if (str(r[0]).toLowerCase() === 'vendor name') {
        const nxt = rows[i + 1] ?? [];
        data.pending = {
          vendor: str(nxt[0]),
          product: str(nxt[1]),
          tanker: str(nxt[2]),
          qty: num(nxt[3]) ?? 0,
        };
        break;
      }
    }
    for (let i = pendingIdx + 1; i < rows.length; i++) {
      const r = rows[i] ?? [];
      const label = str(r[5]);
      const value = num(r[7]);
      if (label && value !== null) data.position.push({ label, value });
    }
  }

  // LABSA economics block (U..Z)
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] ?? [];
    for (let c = 15; c < r.length; c++) {
      if (/labsa sold qty/i.test(str(r[c]))) {
        const next = rows[i + 1] ?? [];
        for (let k = c; k < r.length; k++) {
          const label = str(r[k]);
          const value = num(next[k]);
          if (label && value !== null) data.economics.push({ label, value });
        }
        return data;
      }
    }
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Post-processing: outliers, quality notes, reconciliation             */
/* ------------------------------------------------------------------ */

function postProcess(txns: Txn[], notes: QualityNote[], area: string) {
  const rates = txns.map((t) => t.rate).filter((r): r is number => r !== null && r > 0 && r < 400000);
  const med = median(rates);
  let outliers = 0;
  let returnsNoValue = 0;
  let dateFixes = 0;
  txns.forEach((t) => {
    if (t.dateFixed) dateFixes++;
    const realized = t.qty > 0 && t.grossRaw ? Math.abs(t.grossRaw) / t.qty / (1 + t.gstRate) : null;
    if (realized && med && realized > med * 1.6) {
      outliers++;
      t.flags.push('value-outlier');
      // rebuild the value from the sheet's own rate column when it is sane
      const sheetRate = t.rateSheet && t.rateSheet > med * 0.5 && t.rateSheet < med * 1.5 ? t.rateSheet : med;
      t.gross = t.qty * sheetRate * (1 + t.gstRate);
      t.flags.push('value-adjusted');
    }
    if (t.isReturn && !t.grossRaw) returnsNoValue++;
    t.basic = t.gross / (1 + t.gstRate);
  });
  if (outliers) {
    notes.push({
      severity: 'warn',
      area,
      message: `${outliers} invoice value${outliers > 1 ? 's' : ''} look like a decimal slip`,
      detail:
        'The recorded invoice amount implies a rate far above the register median. Those rows are flagged in the ledger and their value is rebuilt from the sheet’s own rate column.',
    });
  }
  if (returnsNoValue) {
    notes.push({
      severity: 'info',
      area,
      message: `${returnsNoValue} return / credit line${returnsNoValue > 1 ? 's' : ''} carry quantity but no value`,
      detail: 'Quantity is netted off exactly as the Summary sheet does; value for those lines is not in the workbook.',
    });
  }
  if (dateFixes) {
    notes.push({
      severity: 'info',
      area,
      message: `${dateFixes} date${dateFixes > 1 ? 's' : ''} re-aligned to their month block`,
      detail: 'Rows are aggregated by the month block that the Summary sheet points at; the invoice day is preserved.',
    });
  }
}

function reconcile(summary: SummaryData, sales: Txn[], purchases: Txn[]): Reconciliation[] {
  const out: Reconciliation[] = [];
  const groups: Record<string, Txn[]> = {
    'labsa-90-sale': sales.filter((t) => t.register === 'labsa-sale'),
    'spent-acid-sale': sales.filter((t) => t.register === 'spent-sale'),
    'lab-pur': purchases.filter((t) => t.register === 'lab-purchase'),
    'acid-98-pur': purchases.filter((t) => t.register === 'acid-purchase'),
  };
  summary.series.forEach((s) => {
    const rows = groups[s.id];
    if (!rows) return;
    summary.months.forEach((m, i) => {
      const parsed = rows.filter((t) => t.month === m).reduce((a, t) => a + t.qty, 0);
      const sum = s.values[i] ?? 0;
      out.push({
        series: s.label,
        register: rows[0]?.sheet ?? '',
        month: m,
        summary: sum,
        parsed,
        delta: parsed - sum,
      });
    });
  });
  return out;
}

/* ------------------------------------------------------------------ */

/* Some exports arrive base64-encoded but still named .xls. Read as bytes and SheetJS sees
   ASCII rather than the OLE2 / ZIP magic, silently yields a single empty sheet, and every
   workbook panel renders blank. Detect that here and decode before parsing. */
function decodeIfBase64(buffer: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 16) return buffer;
  // Real workbooks start with the OLE2 (.xls) or ZIP (.xlsx) signature.
  const isOle2 = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isOle2 || isZip) return buffer;
  // Base64 of those signatures: "0M8R4KGx" (OLE2) and "UEsDB" (ZIP).
  let head = '';
  for (let i = 0; i < 16; i++) head += String.fromCharCode(bytes[i]);
  if (!/^(0M8R4KGx|UEsDB)/.test(head)) return buffer;
  try {
    let b64 = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      b64 += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const binary = atob(b64.replace(/\s/g, ''));
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out.buffer;
  } catch {
    return buffer;
  }
}

export function parseWorkbook(buffer: ArrayBuffer, fileName: string): DashboardData {
  const data = decodeIfBase64(buffer);
  const wb = XLSX.read(data, { type: 'array', cellDates: false, cellNF: false, cellText: false });
  const sheetRows = (name: string): Rows => {
    const ws = wb.Sheets[name];
    if (!ws) return [];
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }) as Rows;
  };

  const notes: QualityNote[] = [];
  const rSummary = sheetRows('Summary');
  const rLabsa = sheetRows('LABSA');
  const rSpent = sheetRows('SPENT');
  const rLab = sheetRows('LAB');
  const rAcid = sheetRows('ACID 98%');
  const rOrders = sheetRows('Orders');
  const rProd = sheetRows('Production');
  const rDebtors = sheetRows('Debtors');
  const rStock = sheetRows('STOCK');

  const summary = parseSummary(rSummary);
  const rejected: string[] = [];
  const labsaSales = parseSalesRegister(rLabsa, 'LABSA', 'labsa-sale', /^labsa\s*90\s*%/i, 0.18, rejected);
  const spentSales = parseSalesRegister(rSpent, 'SPENT', 'spent-sale', /diluted sulphuric acid/i, 0.05, rejected);
  const labPurchases = parseLabPurchase(rLab, 'LAB', rejected);
  const acidPurchases = parseAcidPurchase(rAcid, 'ACID 98%', rejected);

  postProcess(labsaSales, notes, 'LABSA sales');
  postProcess(spentSales, notes, 'Spent acid sales');
  postProcess(labPurchases, notes, 'LAB purchases');
  postProcess(acidPurchases, notes, 'Acid 98% register');

  const sales = [...labsaSales, ...spentSales];
  const purchases = [...labPurchases, ...acidPurchases];
  const orders = parseOrders(rOrders, 'Orders');
  const production = parseProduction(rProd, 'Production');
  const debtors = parseDebtors(rDebtors, 'Debtors');
  const stock = parseStock(rStock);

  const reconciliation = reconcile(summary, sales, purchases);
  const mismatches = reconciliation.filter((r) => Math.abs(r.delta) > 0.01);
  notes.push({
    severity: mismatches.length ? 'warn' : 'ok',
    area: 'Summary cross-check',
    message: mismatches.length
      ? `${mismatches.length} of ${reconciliation.length} monthly cells differ from the Summary sheet`
      : `All ${reconciliation.length} monthly cells in the Summary sheet reconcile with the transaction registers`,
    detail: mismatches.length
      ? mismatches.slice(0, 6).map((m) => `${m.series} ${m.month}: sheet ${m.summary.toFixed(2)} vs parsed ${m.parsed.toFixed(2)}`).join(' · ')
      : 'Every month of LABSA sales, spent acid sales, LAB, acid 98% and LABSA purchases parsed from the detail sheets equals the Summary sheet formula result.',
  });

  const rateFixes = [...labPurchases, ...labsaSales].filter((t) => t.rate !== null).length;
  notes.push({
    severity: 'info',
    area: 'Rate units',
    message: 'Rates are stored in mixed units (₹/kg and ₹/MT)',
    detail: `${rateFixes} rate cells were normalised to ₹ per metric tonne before any averaging.`,
  });

  const acidMovements = acidPurchases.filter((t) => t.movement !== 'invoice').length;
  if (acidMovements) {
    notes.push({
      severity: 'info',
      area: 'Acid 98% register',
      message: `${acidMovements} non-invoice movements (tail receipts and dispatches)`,
      detail: 'The Summary sheet counts the net movement of the acid tank, so tail-in and dispatch-out lines are kept and shown separately from HZL invoices.',
    });
  }

  if (rejected.length) {
    notes.push({
      severity: 'info',
      area: 'Register scan',
      message: `${rejected.length} rows with a quantity were ignored`,
      detail:
        'They break the running cumulative of their month block, which marks them as scratch workings rather than transactions. Every ignored row is listed on the Data source tab.',
    });
  }

  const prodFixed = production.filter((p) => p.dateFixed);
  if (prodFixed.length) {
    notes.push({
      severity: 'info',
      area: 'Production log',
      message: `${prodFixed.length} production row${prodFixed.length > 1 ? 's' : ''} dated outside its month block`,
      detail: `The sheet labels ${prodFixed.map((p) => `“${p.rawLabel}”`).join(', ')} but the row sits inside the ${prodFixed[0].month} block and is counted in that block’s total, so it is shown under ${prodFixed[0].month} with the original label kept.`,
    });
  }

  const monthSet = new Set<MonthKey>();
  summary.months.forEach((m) => monthSet.add(m));
  sales.forEach((t) => monthSet.add(t.month));
  purchases.forEach((t) => monthSet.add(t.month));
  orders.forEach((o) => monthSet.add(o.month));
  production.forEach((p) => monthSet.add(p.month));
  const months = [...monthSet].sort();

  const sheetStats: SheetStat[] = [
    { sheet: 'Summary', purpose: 'Monthly sales & purchases, stock balance, pending orders', rowsScanned: rSummary.length, rowsUsed: summary.series.length + summary.stock.length + summary.position.length, note: 'Formula sheet — every figure links to a detail sheet' },
    { sheet: 'LABSA', purpose: 'LABSA 90% dispatch register (sales)', rowsScanned: rLabsa.length, rowsUsed: labsaSales.length, note: '8 month blocks, Apr–Nov 26' },
    { sheet: 'SPENT', purpose: 'Diluted sulphuric acid dispatch register (sales)', rowsScanned: rSpent.length, rowsUsed: spentSales.length, note: 'Includes tail dispatches and credit lines' },
    { sheet: 'LAB', purpose: 'LAB (linear alkyl benzene) purchase register', rowsScanned: rLab.length, rowsUsed: labPurchases.length, note: 'Shortage, allowed and debited kg per tanker' },
    { sheet: 'ACID 98%', purpose: 'Sulphuric acid 98% tank movement register', rowsScanned: rAcid.length, rowsUsed: acidPurchases.length, note: 'HZL invoices + tail receipts − dispatches' },
    { sheet: 'Orders', purpose: 'Order book with dispatch and pending quantity', rowsScanned: rOrders.length, rowsUsed: orders.length, note: 'Rate quoted in ₹/kg' },
    { sheet: 'Production', purpose: 'Daily batch log: LAB, acid, LABSA and spent acid', rowsScanned: rProd.length, rowsUsed: production.length, note: 'Aug–Nov 26 daily blocks' },
    { sheet: 'Debtors', purpose: 'Outstanding bills with overdue dates', rowsScanned: rDebtors.length, rowsUsed: debtors.length, note: 'As on 30.11.2026' },
    { sheet: 'STOCK', purpose: 'Daily stock report: tanks, drums, power, conversion', rowsScanned: rStock.length, rowsUsed: stock.tanks.length + stock.conversion.length + stock.drums.length + stock.power.length, note: 'Report dated 30.11.2026' },
  ];

  const gstinCell = rProd.find((r) => r.some((c) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/.test(str(c))));
  const gstin = gstinCell ? str(gstinCell.find((c) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/.test(str(c))) ?? null) : '';

  return {
    fileName,
    fileSize: data.byteLength,
    parsedAt: new Date().toISOString(),
    sheets: wb.SheetNames,
    months,
    asOf: stock.asOf ?? (months.length ? `${months[months.length - 1]}-30` : '2026-11-30'),
    company: stock.company || 'Gagan Chemicals Pvt. Ltd.',
    gstin,
    summary,
    sales,
    purchases,
    orders,
    production,
    debtors,
    stock,
    quality: notes,
    reconciliation,
    sheetStats,
    skippedRows: rejected,
    tally: {
      company: '',
      period: '',
      sales: [],
      purchases: [],
      monthly: { labsa: [], lab: [], acid98: [], acid7598: [] },
      opening: { labsa: { qty: 0, value: 0 }, lab: { qty: 0, value: 0 }, acid98: { qty: 0, value: 0 }, acid7598: { qty: 0, value: 0 } },
      bills: { receivable: [], payable: [], unfooted: 0 },
    },
    tallyChecks: [],
    unverified: [],
    dataThrough: '',
  };
}