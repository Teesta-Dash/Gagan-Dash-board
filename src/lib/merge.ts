/* Combines the operations workbook with the Tally registers into the single data set
   the dashboard renders. Tally is authoritative for sales and purchases; the workbook
   still supplies orders, the daily production log, the stock report and debtors. */
import type { DashboardData, MonthKey, TallyCheck, Txn } from './types';
import type { TallyData, TallyMonthRow } from './tally';
import { normTallyParty } from './tally';

export const FROM_MONTH: MonthKey = '2026-07';
const FROM_DATE = '2026-07-01';

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

function monthTotals(rows: TallyMonthRow[], pick: (r: TallyMonthRow) => number): Map<MonthKey, number> {
  const m = new Map<MonthKey, number>();
  rows.forEach((r) => m.set(r.month, pick(r)));
  return m;
}

/** The Tally sales register exports Sales vouchers only, so the credit note that cancels a
    dispatch is missing and the register runs ahead of the Tally monthly summary. The workbook
    records those returns, so add each one as its own negative line next to the invoice it
    cancels. Flipping the invoice itself subtracted the quantity twice: a 29.630 MT return
    moved the September total 59.260 MT instead of 29.630 MT, and overshot Tally by as much
    as it previously overshot in the other direction. */
function applyReturns(sales: Txn[], workbookSales: Txn[]): number {
  const signatures = workbookSales
    .filter((t) => t.register === 'labsa-sale' && t.isReturn && t.month >= FROM_MONTH)
    .map((t) => ({ party: t.party, qty: Math.abs(t.qty), month: t.month }));

  const loose = (a: string, b: string) => {
    const x = a.toLowerCase().replace(/[^a-z]/g, '');
    const y = b.toLowerCase().replace(/[^a-z]/g, '');
    return x === y || x.includes(y) || y.includes(x);
  };

  const used = new Set<string>();
  const pending: { at: number; row: Txn }[] = [];

  signatures.forEach((sig, i) => {
    const candidates = sales.filter(
      (t) =>
        !t.isReturn &&
        !used.has(t.id) &&
        t.register === 'labsa-sale' &&
        t.month === sig.month &&
        Math.abs(t.qty - sig.qty) < 0.011,
    );
    // prefer the buyer match; fall back to the quantity when the workbook and Tally spell the party differently
    const hit = candidates.find((t) => loose(normTallyParty(t.party), sig.party)) ?? (candidates.length === 1 ? candidates[0] : undefined);
    if (!hit) return;
    used.add(hit.id);
    hit.flags.push('returned');
    hit.remarks = [hit.remarks, 'returned by the customer — credit note is not in the Tally register export']
      .filter(Boolean)
      .join(' · ');
    pending.push({
      at: sales.indexOf(hit),
      row: {
        ...hit,
        id: `${hit.id}-return-${i}`,
        docNo: hit.docNo ? `${hit.docNo} · return` : 'return',
        qty: -Math.abs(hit.qty),
        gross: -Math.abs(hit.gross),
        grossRaw: -Math.abs(hit.grossRaw),
        basic: -Math.abs(hit.basic),
        isReturn: true,
        flags: ['return-matched'],
        remarks: 'sales return matched to the workbook — offsets the original invoice',
      },
    });
  });

  // splice from the back so the earlier indices stay valid
  pending
    .slice()
    .sort((a, b) => b.at - a.at)
    .forEach(({ at, row }) => sales.splice(at + 1, 0, row));
  return pending.length;
}

export function buildDashboard(wb: DashboardData, tally: TallyData): DashboardData {
  const tallyLoaded = tally.sales.length > 0 && tally.purchases.length > 0;
  const sales = tallyLoaded ? tally.sales.map((t) => ({ ...t })) : wb.sales.filter((t) => t.month >= FROM_MONTH).map((t) => ({ ...t }));
  const purchases = tallyLoaded ? tally.purchases.map((t) => ({ ...t })) : wb.purchases.filter((t) => t.month >= FROM_MONTH).map((t) => ({ ...t }));
  const flipped = tallyLoaded ? applyReturns(sales, wb.sales) : 0;

  const orders = wb.orders.filter((o) => o.month >= FROM_MONTH);
  const production = wb.production.filter((p) => p.month >= FROM_MONTH);
  const debtors = wb.debtors.filter((d) => (d.billDate ?? '9999') >= FROM_DATE);

  const months = [...new Set<MonthKey>([...tally.monthly.labsa.map((r) => r.month), ...sales.map((t) => t.month), ...purchases.map((t) => t.month)])].sort();

  const byMonth = <T extends { month: MonthKey }>(rows: T[], f: (r: T) => number) => {
    const m = new Map<MonthKey, number>();
    rows.forEach((r) => m.set(r.month, (m.get(r.month) ?? 0) + f(r)));
    return m;
  };

  /* ---------------- checks ---------------- */
  const checks: TallyCheck[] = [];
  const push = (c: Omit<TallyCheck, 'delta'>) => checks.push({ ...c, delta: round3(c.dashboard - c.reference) });

  // 1. Tally register (vouchers) against the Tally monthly stock summary
  const regLabsa = byMonth(sales.filter((t) => t.register === 'labsa-sale'), (t) => t.qty);
  const regAcid = byMonth(sales.filter((t) => t.register === 'spent-sale'), (t) => t.qty);
  const regLab = byMonth(purchases.filter((t) => t.register === 'lab-purchase'), (t) => t.qty);
  const regAcidIn = byMonth(purchases.filter((t) => t.register === 'acid-purchase'), (t) => t.qty);
  const sumLabsa = monthTotals(tally.monthly.labsa, (r) => r.outQty);
  const sumAcid = monthTotals(tally.monthly.acid7598, (r) => r.outQty);
  const sumLab = monthTotals(tally.monthly.lab, (r) => r.inQty);
  const sumAcidIn = monthTotals(tally.monthly.acid98, (r) => r.inQty);

  months.forEach((m) => {
    if (sumLabsa.has(m)) push({ area: 'LABSA sales', month: m, label: 'Register vouchers vs monthly summary', dashboard: regLabsa.get(m) ?? 0, reference: sumLabsa.get(m) ?? 0, unit: 'MT', source: 'Tally' });
    if (sumAcid.has(m)) push({ area: 'Acid 75–98% sales', month: m, label: 'Register vouchers vs monthly summary', dashboard: regAcid.get(m) ?? 0, reference: sumAcid.get(m) ?? 0, unit: 'MT', source: 'Tally' });
    if (sumLab.has(m)) push({ area: 'LAB purchases', month: m, label: 'Register vouchers vs monthly summary', dashboard: regLab.get(m) ?? 0, reference: sumLab.get(m) ?? 0, unit: 'MT', source: 'Tally' });
    if (sumAcidIn.has(m)) push({ area: 'Acid 98% inwards', month: m, label: 'Register vouchers vs monthly summary', dashboard: regAcidIn.get(m) ?? 0, reference: sumAcidIn.get(m) ?? 0, unit: 'MT', source: 'Tally' });
  });

  // 2. workbook Summary sheet against the Tally monthly summaries
  const wbMonths = wb.summary.months;
  const seriesId: Record<string, string> = {
    'Labsa 90% Sale': 'labsa',
    'Spent Acid Sale': 'acid',
    'LAB  Pur.': 'lab',
    'Acid 98% Pur.': 'acidIn',
  };
  wb.summary.series.forEach((s) => {
    const key = seriesId[s.label];
    if (!key) return;
    const ref =
      key === 'labsa' ? sumLabsa : key === 'acid' ? sumAcid : key === 'lab' ? sumLab : sumAcidIn;
    wbMonths.forEach((m, i) => {
      if (m < FROM_MONTH || !ref.has(m)) return;
      push({ area: s.label, month: m, label: 'Workbook Summary vs Tally summary', dashboard: s.values[i] ?? 0, reference: ref.get(m) ?? 0, unit: 'MT', source: 'Workbook vs Tally' });
    });
  });

  // 3. daily production log against Tally LABSA inwards (= production)
  const prodByMonth = byMonth(production, (p) => p.labsa);
  months.forEach((m) => {
    if (!prodByMonth.has(m) || !sumLabsa.has(m)) return;
    const inQ = tally.monthly.labsa.find((r) => r.month === m)?.inQty ?? 0;
    push({ area: 'LABSA production', month: m, label: 'Workbook batch log vs Tally LABSA inwards', dashboard: prodByMonth.get(m) ?? 0, reference: inQ, unit: 'MT', source: 'Workbook vs Tally' });
  });

  // 4. closing stock on 30 Nov against the Tally closing balance
  const nov = tally.monthly.labsa.find((r) => r.month === '2026-11');
  if (nov) {
    const wbStock = wb.summary.stock;
    const find = (re: RegExp) => wbStock.find((s) => re.test(s.product))?.closing ?? 0;
    push({ area: 'Closing stock 30 Nov', month: null, label: 'LABSA — workbook vs Tally closing balance', dashboard: find(/labsa/i), reference: nov.closeQty, unit: 'MT', source: 'Workbook vs Tally' });
    const novLab = tally.monthly.lab.find((r) => r.month === '2026-11');
    if (novLab) push({ area: 'Closing stock 30 Nov', month: null, label: 'LAB — workbook vs Tally closing balance', dashboard: find(/^lab$/i), reference: novLab.closeQty, unit: 'MT', source: 'Workbook vs Tally' });
    const novAcid = tally.monthly.acid98.find((r) => r.month === '2026-11');
    if (novAcid) push({ area: 'Closing stock 30 Nov', month: null, label: 'Acid 98% — workbook vs Tally closing balance', dashboard: find(/acid/i), reference: novAcid.closeQty, unit: 'MT', source: 'Workbook vs Tally' });
  }

  const lastDate = [...sales, ...purchases].map((t) => t.date ?? '').sort().pop() ?? '';

  const summary = {
    ...wb.summary,
    months: wb.summary.months.filter((m) => m >= FROM_MONTH),
    series: wb.summary.series.map((s) => ({
      ...s,
      values: wb.summary.months.map((m, i) => (m >= FROM_MONTH ? s.values[i] ?? 0 : null)).filter((v): v is number => v !== null),
      fy: sum(wb.summary.months.map((m, i) => (m >= FROM_MONTH ? s.values[i] ?? 0 : 0))),
    })),
  };

  // A month whose stock journal has not been posted yet: dispatches but no production.
  const openProduction = [...tally.monthly.labsa]
    .sort((a, b) => a.month.localeCompare(b.month))
    .filter((r) => r.closeQty < 0 && r.inQty === 0 && r.outQty > 0)
    .pop();

  const quality = [
    {
      severity: 'ok' as const,
      area: 'Sources',
      message: `Sales and purchases come from the Tally registers (${tally.period})`,
      detail: 'The dashboard shows Tally for sales, purchases and stock movement, and the operations workbook for orders, the daily batch log, tank dips and debtors.',
    },
    {
      severity: 'info' as const,
      area: 'Period',
      message: `Only data from ${FROM_MONTH} onwards is shown`,
      detail: 'April to June 2026 rows in the workbook are outside the Tally registers and have been dropped.',
    },
    {
      severity: 'info' as const,
      area: 'Register vs stock summary',
      message: 'The register exports carry Sales and Purchase vouchers only',
      detail:
        'Journals, stock journals, credit notes and debit notes move stock but are not in the two register exports, so the monthly summary is the fuller figure. The gaps this period are acid 98% inwards (journals OCT-26 of 318.870 MT and NOV-26 of 75.056 MT), LAB inwards (four shortage debit notes DN/26-27/8 to 11 totalling 0.450 MT in December) and LABSA dispatches (credit notes of 29.630 MT in September and 29.930 MT in November).',
    },
    {
      severity: flipped ? ('info' as const) : ('ok' as const),
      area: 'Sales returns',
      message: `${flipped} returned LABSA invoice${flipped === 1 ? '' : 's'} netted off`,
      detail: 'Tally lists the original sale vouchers; the workbook records the returns. Each return is added as its own negative line beside the invoice it cancels, so the register ties to the Tally monthly summary.',
    },
    ...(openProduction
      ? [
          {
            severity: 'warn' as const,
            area: 'LABSA stock',
            message: `${openProduction.label} production is not journalised yet — LABSA stock reads ${openProduction.closeQty.toFixed(3)} MT`,
            detail:
              'Tally books a whole month of LABSA production as one stock journal dated the last day of the month, and the LAB and acid 98% it consumes go out on the same voucher. Until that voucher is posted the month shows dispatches against no production, so LABSA closing stock is negative and LAB and acid 98% stock are overstated by the quantities still to be consumed.',
          },
        ]
      : []),
  ];

  const sheetStats = [
    { sheet: 'Tally · Sales Register', purpose: 'LABSA 90% and acid 75–98% sales vouchers', rowsScanned: tally.sales.length, rowsUsed: tally.sales.length, note: tally.period },
    { sheet: 'Tally · Purchase Register', purpose: 'LAB, acid 98%, diluted acid, barrels and stores', rowsScanned: tally.purchases.length, rowsUsed: tally.purchases.length, note: tally.period },
    { sheet: 'Tally · Monthly summaries', purpose: 'Inwards, outwards and closing balance per item', rowsScanned: tally.monthly.labsa.length * 4, rowsUsed: tally.monthly.labsa.length * 4, note: 'LABSA, LAB, acid 98%, acid 75–98%' },
    ...wb.sheetStats
      .filter((s) => ['Orders', 'Production', 'Debtors', 'STOCK', 'Summary'].includes(s.sheet))
      .map((s) => ({ ...s, note: `${s.note} · filtered to ${FROM_MONTH} onwards` })),
  ];

  return {
    ...wb,
    company: tally.company || wb.company,
    months,
    dataThrough: lastDate || wb.asOf,
    summary,
    sales,
    purchases,
    orders,
    production,
    debtors,
    quality,
    sheetStats,
    tally,
    tallyChecks: checks,
    unverified: [
      { area: 'Sales orders', reason: 'The Tally sheet has no sales order register — the Orders tab of the workbook is the only source.' },
      { area: 'Debtors', reason: 'No Tally receivables export is linked; ageing is shown as recorded in the workbook.' },
      { area: 'Daily production log', reason: 'Tally only gives monthly LABSA inwards, so only monthly totals can be compared.' },
      { area: 'Tank dips and capacity', reason: 'The tank report exists only in the workbook; only the closing balances can be checked against Tally.' },
      { area: 'Freight terms per voucher', reason: 'Tally records carriage outward as an amount, not as an ex-plant / FOR term.' },
    ],
  };
}
