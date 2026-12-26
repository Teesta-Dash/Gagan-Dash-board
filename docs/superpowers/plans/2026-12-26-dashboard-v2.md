# Dashboard v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add average-rate reporting, Tally-sourced debtors and creditors with a Taxable + GST split, month-on-month price movement, party comparison, an opening/closing reconciliation, and a data lineage document.

**Architecture:** Data stays file-based. Two new CSVs (`bills-receivable.csv`, `bills-payable.csv`) join the existing Tally exports under `public/uploads/tally/`. New pure functions in `src/lib/` parse and join them; two new views render them. Existing components (`Kpi`, `DataTable`, `charts`, `ui`) are reused without modification.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind v4, framer-motion, lucide-react, xlsx. Vitest is added by Task 0.

**Spec:** `docs/superpowers/specs/2026-12-26-dashboard-v2-design.md`

## Global Constraints

- **No styling changes.** `src/index.css`, `src/App.css`, `src/lib/palette.ts` and every existing component's markup and classes are frozen. The compiled CSS hash must equal the pre-change build's.
- **Existing views are frozen** except: `Sales.tsx` and `Overview.tsx` (KPI labels and FY rate), `Source.tsx` (reconciliation + lineage link), `Receivables.tsx` (snapshot label only).
- **Data as at 26-Dec-26.** Sales register to 26-Dec, purchase register to 25-Dec, stock summaries to 26-Dec.
- **Control totals that must foot exactly:** debtors `Sales`-type bills ₹160,080,397.96 over 70 bills; creditors `Purchase`-type bills ₹175,588,175.80 over 91 bills; sales register gross ₹1,079,156,266.30.
- **Period semantics:** "FY to date" means July 2026 to the latest month with data, per the user's instruction, not April.
- Money is rupees as `number`; quantities are MT to 3 decimals. Never round for storage, only for display.

## Review Focus

Five conditions the spec implies that no task's happy path exercises. Each has its test added to the task that owns the code.

1. **A month with quantity zero.** `weightedRateFor` must return `null`, not `NaN` or `Infinity`. August acid 75-98% has 420.147 MT in and zero out. — Task 5
2. **An invoice spanning several item rows.** `GAGAN/26-27/0066` carries two LABSA lines. The tax-split join must sum the voucher's rows, not take the first. — Task 3
3. **A party spelled differently between reports.** "Aaditya Finechem Pvt. Ltd. (Jodhpur Unit)" in the outstandings vs the register spelling. Unmatched parties must be reported, never silently dropped. — Task 4
4. **Jan–Mar rows carrying a closing value but no movement.** The monthly CSVs repeat December's closing into January, February and March. These must not count as months with data. — Task 5
5. **Negative closing stock.** LABSA December closes at −912.761 MT / −₹18.11 Cr. Reconciliation and charts must render the negative, not clamp at zero. — Task 8

---

### Task 0: Test harness

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Test: `src/lib/__tests__/smoke.test.ts`

**Interfaces:**
- Produces: `npm test` runs vitest once; `npm run test:watch` watches.

- [ ] **Step 1: Install vitest**

```bash
npm install -D vitest
```

- [ ] **Step 2: Add `vitest.config.ts`** with `test.environment = 'node'` and `test.include = ['src/**/*.test.ts']`.

- [ ] **Step 3: Add scripts** to `package.json`: `"test": "vitest run"`, `"test:watch": "vitest"`.

- [ ] **Step 4: Write `smoke.test.ts`** asserting `sum([1,2,3]) === 6` using the existing `sum` from `src/lib/analytics.ts`.

- [ ] **Step 5: Run `npm test`** — Expected: 1 passed.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts src/lib/__tests__/smoke.test.ts
git commit -m "add vitest"
```

---

### Task 1: Refresh the Tally data files

**Files:**
- Create: `scripts/import-tally.mjs`
- Modify: `public/uploads/tally/{sales-register,purchase-register,monthly-labsa,monthly-lab,monthly-acid98,monthly-acid7598}.csv`
- Create: `public/uploads/tally/{bills-receivable,bills-payable}.csv`
- Test: `src/lib/__tests__/datafiles.test.ts`

**Interfaces:**
- Produces: `bills-receivable.csv` and `bills-payable.csv`, each with header
  `Date,Ref No.,Party,Voucher Type,Pending Amount,Due On,Overdue Days`,
  one row per bill, amounts unformatted.

The two source workbooks are at `/mnt/user-data/uploads/c95d15f7-New_Microsoft_Excel_Worksheet.xlsx`
and `/mnt/user-data/uploads/86bb2045-New_Microsoft_Excel_Worksheet.xlsx`. The second
supersedes the first and adds sheets `BR` and `BP`.

In `BR`/`BP` a bill is a row with a numeric `Pending Amount` (column 6) and a party
name (column 2); the rows beneath it until the next bill are its detail, and the
first of those whose column 2 is one of `Sales / Purchase / Payment / Receipt /
Journal / Credit Note / Debit Note / Contra` gives the bill's voucher type.

- [ ] **Step 1: Write the failing test** — `datafiles.test.ts` reads the two new CSVs and asserts:
  - `bills-receivable.csv` rows with `Voucher Type === 'Sales'` number 70 and sum to `160080397.96`
  - `bills-payable.csv` rows with `Voucher Type === 'Purchase'` number 91 and sum to `175588175.80`
  - `sales-register.csv` last voucher date is `26-Dec-26`

- [ ] **Step 2: Run `npm test`** — Expected: FAIL, files not found.

- [ ] **Step 3: Write `scripts/import-tally.mjs`** reading the workbook with `xlsx` and writing all eight CSVs in the shape the existing loader already parses. Keep the existing files' header and preamble layout exactly — `src/lib/tally.ts` locates the header by finding the row whose first cell is `Date`, and `parseMonthly` by the `Particulars` row.

- [ ] **Step 4: Run `node scripts/import-tally.mjs`**, then `npm test` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/import-tally.mjs public/uploads/tally src/lib/__tests__/datafiles.test.ts
git commit -m "refresh Tally exports to 26-Dec-26 and add outstandings"
```

---

### Task 2: Outstandings parser

**Files:**
- Create: `src/lib/outstandings.ts`
- Test: `src/lib/__tests__/outstandings.test.ts`

**Interfaces:**
- Consumes: the CSVs from Task 1; `parseCsv` from `src/lib/tally.ts`.
- Produces:
  ```ts
  export type BillSide = 'receivable' | 'payable';
  export interface BillRow {
    side: BillSide; date: string; ref: string; party: string;
    voucherType: string; amount: number; dueOn: string; overdueDays: number;
    isTrade: boolean;        // Sales on receivable, Purchase on payable
    taxable: number | null;  // filled by Task 3
    gst: number | null;
    bucket: string | null;   // filled by Task 4
  }
  export function parseBills(text: string, side: BillSide): BillRow[];
  export function tradeTotal(rows: BillRow[]): number;
  export function nonTradeByType(rows: BillRow[]): { type: string; count: number; amount: number }[];
  ```

- [ ] **Step 1: Write the failing test** asserting, over the real `bills-receivable.csv`:
  - `parseBills(...).filter(b => b.isTrade).length === 70`
  - `tradeTotal(...)` is within `0.005` of `160080397.96`
  - `nonTradeByType(...)` contains `{ type: 'Journal', count: 29 }` and `{ type: 'Payment', count: 30 }`

- [ ] **Step 2: Run the test** — Expected: FAIL, module not found.

- [ ] **Step 3: Implement `src/lib/outstandings.ts`** with the signatures above. `isTrade` is `voucherType === 'Sales'` for receivable and `'Purchase'` for payable.

- [ ] **Step 4: Run the test** — Expected: PASS.

- [ ] **Step 5: Commit**

---

### Task 3: Tax split join

**Files:**
- Modify: `src/lib/outstandings.ts`
- Test: `src/lib/__tests__/outstandings.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface InvoiceTax { taxable: number; gst: number }
  export function invoiceTaxIndex(salesCsv: string, purchaseCsv: string): Map<string, InvoiceTax>;
  export function applyTaxSplit(bills: BillRow[], index: Map<string, InvoiceTax>): BillRow[];
  ```

Taxable columns on the sales side are `SALES LABSA`, `SULPHURIC ACID 75-98%`,
`Carriage Outward-LABSA GST` and `Insurance Outward`; GST columns are every
header containing `OUTPUT`. On the purchase side taxable is every ledger column
and GST is every header containing `Input Tax Credit`. A voucher's figures are
the sum over all its rows.

- [ ] **Step 1: Write the failing tests**
  - 59 of the 70 trade receivable bills get a non-null `taxable`
  - those 59 sum to `148498353.00` in `amount`
  - for every bill with a split, `taxable + gst` is within `1.00` of `amount`
  - **Review Focus 2:** `GAGAN/26-27/0066` returns taxable `208760` — the sum of both of its LABSA rows, not one

- [ ] **Step 2: Run the tests** — Expected: FAIL.

- [ ] **Step 3: Implement** both functions. Bills with no matching voucher keep `taxable: null, gst: null`.

- [ ] **Step 4: Run the tests** — Expected: PASS.

- [ ] **Step 5: Commit**

---

### Task 4: Creditor classification

**Files:**
- Create: `src/lib/supplierBuckets.ts`, `public/uploads/tally/supplier-buckets.json`
- Test: `src/lib/__tests__/supplierBuckets.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Bucket = 'lab-acid' | 'other-raw' | 'other' | 'unclassified';
  export function bucketFromRegister(purchaseCsv: string): Map<string, Bucket>;
  export function applyBuckets(bills: BillRow[], map: Map<string, Bucket>, overrides: Record<string, Bucket>): BillRow[];
  ```

A supplier is `lab-acid` when their purchase value in `LAB Purchase`,
`Sulphuric Acid 98%` or `DILUTED SULPHURIC ACID 75%` is at least their value in
the other ledger columns, `other-raw` when it is less, and `unclassified` when
they have no voucher in the register. `supplier-buckets.json` holds manual
overrides keyed by exact party name and starts as `{}`.

- [ ] **Step 1: Write the failing tests**
  - 65 payable bills bucket to `lab-acid`, summing to `160070552.80`
  - 4 bucket to `other-raw`, summing to `192850.00`
  - 22 bucket to `unclassified`, summing to `15324773.00`
  - **Review Focus 3:** `applyBuckets` with an override `{"SHRI TECHNO ENGINEERING COMAPNY": "other"}` moves that supplier's two bills out of `unclassified`, and no bill is ever dropped — input and output lengths are equal

- [ ] **Step 2: Run the tests** — Expected: FAIL.

- [ ] **Step 3: Implement.** Match party to supplier on a normalised key (lowercase, non-alphanumerics stripped), falling back to a containment match either way.

- [ ] **Step 4: Run the tests** — Expected: PASS.

- [ ] **Step 5: Commit**

---

### Task 5: Weighted average rates

**Files:**
- Modify: `src/lib/analytics.ts`, `src/views/Sales.tsx`, `src/views/Overview.tsx`, `src/views/Purchases.tsx`
- Test: `src/lib/__tests__/rates.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface RatePoint { month: MonthKey; rate: number | null; qty: number; value: number }
  // TallyMonthRow is imported from '../lib/tally'
  export function monthlyRates(rows: TallyMonthRow[], dir: 'in' | 'out'): RatePoint[];
  export function fyWeightedRate(rows: TallyMonthRow[], dir: 'in' | 'out'): number | null;
  ```

`fyWeightedRate` is `Σ value ÷ Σ quantity` over months with non-zero quantity.

- [ ] **Step 1: Write the failing tests**
  - `fyWeightedRate(labsa, 'out')` equals `699911535.60 / 4109.742` to within `0.5`
  - **Review Focus 1:** a month with `outQty === 0` yields `rate: null`, and no `RatePoint.rate` is `NaN` or `Infinity`
  - **Review Focus 4:** `monthlyRates` returns 6 points for LABSA — July to December — and no January, February or March entry

- [ ] **Step 2: Run the tests** — Expected: FAIL.

- [ ] **Step 3: Implement** both functions in `analytics.ts`.

- [ ] **Step 4: Relabel the KPIs.** In `Sales.tsx` `Realised LABSA rate` → `Average LABSA rate` and `Acid realised rate` → `Average acid rate`; in `Purchases.tsx` the subtitle `realised LAB purchase rate` → `average LAB purchase rate`; the same relabel anywhere `Overview.tsx` repeats them. Where the selected period is `all`, the KPI value becomes `fyWeightedRate(...)` and the sub-label reads `FY to date (Jul–Dec)`; for a single month it keeps today's behaviour and delta. Change no classes or layout.

- [ ] **Step 5: Run `npm test` and `npm run build`** — Expected: tests pass, build succeeds.

- [ ] **Step 6: Commit**

---

### Task 6: Pricing tab

**Files:**
- Create: `src/views/Pricing.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `monthlyRates`, `fyWeightedRate` (Task 5).
- Produces: `export function Pricing({ data, period }: ViewProps)`, with `ViewProps` imported from `./helpers` as the other views do.

- [ ] **Step 1: Build the view** using only existing primitives: a `Kpi` row of the four FY-to-date average rates (LABSA sale, acid sale, LAB purchase, acid 98% purchase); a `GroupedBars` or `Scatter` panel of monthly rate by product; a second panel indexing each line to its own FY average so the four are comparable on one scale; a `Callout` stating that the data covers July to December, less than one annual cycle, so this is month-on-month movement and not a demonstrated seasonal pattern.

- [ ] **Step 2: Register the tab** in `App.tsx`: add `'pricing'` to `TabId`, an entry to `TABS` after `receivables`, and the render line. Pick an existing `lucide-react` icon already imported if one fits; otherwise import one.

- [ ] **Step 3: Run `npm run build`** — Expected: success.

- [ ] **Step 4: Verify the CSS hash is unchanged** against the pre-change build.

- [ ] **Step 5: Commit**

---

### Task 7: Parties tab

**Files:**
- Create: `src/views/Parties.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `parseBills`, `applyTaxSplit`, `tradeTotal`, `nonTradeByType`, `applyBuckets`.
- Produces: `export function Parties({ data, period }: ViewProps)`, with `ViewProps` imported from `./helpers`.

- [ ] **Step 1: Build the debtors and creditors tables** with `DataTable`, columns Party · Bill no. · Bill date · Days overdue · Taxable · GST · Total, a totals row, and `—` wherever `taxable` is null. Creditors are grouped by bucket with a subtotal each.

- [ ] **Step 2: Add the non-trade panel** listing `nonTradeByType` for both sides, with a `Callout` explaining that these are payments, receipts and journals not knocked off against their bills, and that they are excluded from the trade totals above.

- [ ] **Step 3: Add the party comparison panel** — two `Segmented` or select controls defaulting to the two largest parties by value, comparing tonnes, value, average rate, invoice count, average days overdue on open bills, current outstanding, and share of total. Label the days metric "average days overdue", never "days to pay".

- [ ] **Step 4: Register the tab** in `App.tsx` as in Task 6.

- [ ] **Step 5: Run `npm run build`** and verify the CSS hash — Expected: success, hash unchanged.

- [ ] **Step 6: Commit**

---

### Task 8: Opening/closing reconciliation

**Files:**
- Modify: `src/views/Source.tsx`, `src/lib/analytics.ts`
- Test: `src/lib/__tests__/rates.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface ContinuityRow {
    month: MonthKey; openQty: number; inQty: number; outQty: number;
    closeQty: number; expectedQty: number; breaks: boolean;
  }
  export function continuity(rows: TallyMonthRow[], opening: number): ContinuityRow[];
  ```

- [ ] **Step 1: Write the failing tests**
  - every LABSA month has `breaks === false`
  - **Review Focus 5:** December LABSA returns `closeQty === -912.761` and `expectedQty === -912.761` — the negative is preserved, not clamped

- [ ] **Step 2: Run the tests** — Expected: FAIL.

- [ ] **Step 3: Implement `continuity`.**

- [ ] **Step 4: Add the panel to `Source.tsx`** — one `DataTable` per stock item by month: opening qty/value, inwards, outwards, closing qty/value, and a break flag; plus a yearly row. Reuse the existing table styling.

- [ ] **Step 5: Run `npm test` and `npm run build`** — Expected: pass.

- [ ] **Step 6: Commit**

---

### Task 9: Receivables snapshot label

**Files:**
- Modify: `src/views/Receivables.tsx`

- [ ] **Step 1: Add a `Callout`** at the top of the view reading that these figures come from the operations workbook's Debtors sheet dated 30-Nov-26, that Tally's trade receivables at 26-Dec-26 are ₹16.01 Cr, and that the Parties tab carries the Tally figures. Use the existing `Callout` component; change nothing else.

- [ ] **Step 2: Run `npm run build`** and verify the CSS hash.

- [ ] **Step 3: Commit**

---

### Task 10: Data lineage document

**Files:**
- Create: `docs/DATA-SOURCES.md`
- Modify: `src/views/Source.tsx`

- [ ] **Step 1: Write `docs/DATA-SOURCES.md`** — one section per tab, and within it one entry per panel giving the source file or Tally report, the exact columns used, the transformation applied, and the caveats. Include the known gaps: the December production journal, the register exports excluding journals and credit and debit notes, the eleven bills with no tax split, and the unclassified creditors.

- [ ] **Step 2: Link it from `Source.tsx`** with a plain `<a>` to the file on GitHub.

- [ ] **Step 3: Commit**

---

### Task 11: Final verification

- [ ] **Step 1: Run `npm test`** — Expected: all pass.

- [ ] **Step 2: Run `npm run build`** and diff the compiled CSS against the pre-change hash — Expected: identical.

- [ ] **Step 3: Screenshot every tab** at 1440×1000 and confirm the eight existing tabs are unchanged but for the four permitted edits.

- [ ] **Step 4: Confirm the control totals on screen** match ₹160,080,397.96 and ₹175,588,175.80.

- [ ] **Step 5: Push and confirm the Pages deploy succeeds.**
