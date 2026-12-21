export type MonthKey = string; // '2026-04'

export type RegisterId =
  | 'labsa-sale'
  | 'spent-sale'
  | 'lab-purchase'
  | 'acid-purchase'
  | 'other-purchase';

export interface Txn {
  id: string;
  register: RegisterId;
  sheet: string;
  row: number; // 1-based Excel row, for traceability
  month: MonthKey; // month block the row belongs to (matches Summary sheet)
  date: string | null; // ISO yyyy-mm-dd
  dateRaw: string;
  dateFixed: boolean;
  docNo: string;
  party: string;
  tanker: string;
  transport: string;
  qty: number; // MT, signed (returns are negative)
  gross: number; // INR incl. GST, signed; outliers adjusted
  grossRaw: number; // INR as recorded in the workbook
  basic: number; // INR ex-GST
  rate: number | null; // INR / MT, ex-GST
  rateSheet: number | null; // rate printed in the sheet (normalised to INR/MT)
  gstRate: number;
  term: 'EX-PLANT' | 'FOR' | '';
  freight: number | null; // INR freight billed (structured column only)
  freightRate: number | null; // INR / MT
  paymentTermsDays: number | null;
  dueDate: string | null;
  remarks: string;
  isReturn: boolean;
  flags: string[];
  // purchase-side detail
  shortageKg?: number | null;
  allowedKg?: number | null;
  netShortageKg?: number | null;
  received?: number | null;
  unloadDate?: string | null;
  movement?: 'invoice' | 'tail-in' | 'dispatch-out' | 'other';
  concentration?: number | null;
  item?: string;
}

export interface OrderRow {
  id: string;
  sheet: string;
  row: number;
  date: string | null;
  month: MonthKey;
  customer: string;
  qty: number;
  ratePerKg: number | null;
  ratePerMt: number | null;
  dispatched: number;
  pending: number;
  term: string;
  dealingPerson: string;
  mobile: string;
  deliveryTime: string;
  remark: string;
}

export interface ProductionRow {
  id: string;
  sheet: string;
  row: number;
  date: string | null;
  dateFixed: boolean;
  rawLabel: string;
  month: MonthKey;
  label: string;
  batches: number;
  lab: number;
  acid: number;
  labsa: number;
  spent: number;
  yield: number;
  acidLabRatio: number;
  spentAcidPct: number;
  remark: string;
}

export interface DebtorRow {
  id: string;
  sheet: string;
  row: number;
  billDate: string | null;
  billNo: string;
  party: string;
  amount: number;
  terms: string;
  termsDays: number | null;
  overdueDate: string | null;
  overdueAmount: number;
}

export interface TankRow {
  name: string;
  size: string;
  capacity: number;
  qty: number;
  group: 'Storage' | 'Process';
  row: number;
}

export interface StockData {
  company: string;
  asOf: string | null;
  tanks: TankRow[];
  capacity: { name: string; capacity: number; stock: number; free: number }[];
  materials: { name: string; qty: number }[];
  conversion: { label: string; value: number }[];
  labsaProduction: { label: string; value: number }[];
  drums: { label: string; d230: number; d250: number; d50: number }[];
  power: { label: string; daily: number | null; month: number | null; fy: number | null }[];
}

export interface SummarySeries {
  id: string;
  label: string;
  kind: 'sale' | 'purchase';
  values: number[];
  fy: number;
}

export interface SummaryStockRow {
  product: string;
  opening: number;
  inflow: number;
  outflow: number;
  closing: number;
}

export interface SummaryData {
  months: MonthKey[];
  series: SummarySeries[];
  stock: SummaryStockRow[];
  stockLabels: string[];
  pending: { vendor: string; product: string; tanker: string; qty: number } | null;
  position: { label: string; value: number }[];
  economics: { label: string; value: number }[];
  asOfLabel: string;
}

export interface QualityNote {
  severity: 'ok' | 'info' | 'warn';
  area: string;
  message: string;
  detail?: string;
}

export interface Reconciliation {
  series: string;
  register: string;
  month: MonthKey;
  summary: number;
  parsed: number;
  delta: number;
}

export interface SheetStat {
  sheet: string;
  purpose: string;
  rowsScanned: number;
  rowsUsed: number;
  note: string;
}

export interface TallyCheck {
  area: string;
  month: MonthKey | null;
  label: string;
  dashboard: number;
  reference: number;
  delta: number;
  unit: 'MT' | 'INR';
  source: string;
}

export interface DashboardData {
  fileName: string;
  fileSize: number;
  parsedAt: string;
  sheets: string[];
  months: MonthKey[];
  asOf: string; // ISO date of the report
  company: string;
  gstin: string;
  summary: SummaryData;
  sales: Txn[];
  purchases: Txn[];
  orders: OrderRow[];
  production: ProductionRow[];
  debtors: DebtorRow[];
  stock: StockData;
  quality: QualityNote[];
  reconciliation: Reconciliation[];
  sheetStats: SheetStat[];
  skippedRows: string[];
  tally: import('./tally').TallyData;
  tallyChecks: TallyCheck[];
  unverified: { area: string; reason: string }[];
  dataThrough: string;
}