# Operations dashboard — second round of changes

**Date:** 2026-12-26
**Repo:** Teesta-Dash/Gagan-Dash-board
**Status:** awaiting approval

## Intent

The dashboard currently reports sales, purchases, production and stock, all
derived from Tally register exports plus an operations workbook. Two gaps have
shown up in use:

- It reports only one side of the ledger. Receivables come from a workbook sheet
  that is stale and partial; payables are absent entirely.
- It reports a single month's price as though it were a period figure, so the
  rate on the FY view is really just December's.

The six changes close those gaps, add the price and party analysis needed to act
on them, and write down where every number comes from so the figures can be
checked without reading the code.

## Goals

1. Rates shown as averages, correct at both monthly and FY-to-date level.
2. Debtors and creditors taken from Tally, each bill split Taxable + GST = Total.
3. Month-by-month price movement for sales and purchases, visible on one scale.
4. Side-by-side comparison of any two major parties.
5. Opening and closing stock reconciled to Tally, monthly and for the year.
6. A markdown file documenting the source of every section.

## Non-goals

- Fixing Tally's own data. The unadjusted bill references described below are a
  housekeeping matter inside Tally; the dashboard reports them, it does not
  correct them.
- Any change to styling, fonts, palette or the structure of existing panels.
- Replacing the operations workbook. It remains the source for tanks, orders and
  the batch log; it stops being the source for debtors only.

## Anti-goals

These would make the work a failure even if everything rendered correctly:

- A figure that looks exact but was inferred. Where a bill's tax split cannot be
  established from source, it is marked unavailable rather than back-calculated.
- Silently dropping rows that do not match. Anything that cannot be tied is
  listed, with the reason.
- Describing nine months of data as a proven seasonal pattern.

## Constraints

- **Styling is frozen.** No edits to `index.css`, `App.css`, `palette.ts` or any
  component's layout or type. Verified by diffing the compiled CSS hash, as in
  the previous round.
- **Existing tabs stay as they are**, with two exceptions the user has been told
  about and which are unavoidable: item 1 is by nature a relabel of KPIs on Sales
  and Overview, and item 5 is a reconciliation whose natural home is the Data
  source tab, which already holds the reconciliation checks.
- **Tally is read-only.** Reports are opened and escaped out of; nothing is
  altered.
- **Data currency.** Tally's last entry is 25-Dec-26. The register exports in the
  repo run to 21-Dec-26. Monthly summaries and outstandings will be transcribed
  as at 25-Dec; voucher-level sales and purchase detail remains at 21-Dec until a
  fresh register export is dropped in. This gap is stated on the Data source tab
  rather than hidden.

## Approaches

Two decisions were put to the user; both were settled before this document.

### Where the figures come from

| Option | Trade-off |
| --- | --- |
| Read off the Tally screen now | Works today, needs nothing from the user. A snapshot — refreshing means redoing it. |
| User re-exports, we rebuild | Exact, auditable, repeatable by the user. Exports land on the cloud server and must be carried across. |
| Both | Transcribe now, and have the loader accept an export when one appears. |

**Chosen: read off the Tally screen now.** The transcribed figures are written to
CSVs under `public/uploads/tally/` in the same shape as the existing exports, so
a future export can replace them file-for-file without touching code.

### Where the new content lives

| Option | Trade-off |
| --- | --- |
| Extend existing tabs | Nothing moves, but every tab grows and party comparison has no natural home. |
| Two new tabs | Existing tabs untouched; the new material gets room of its own. |
| Mix | Each item where it belongs, at the cost of touching several existing tabs. |

**Chosen: two new tabs.**

## Design

### Tab layout

Two tabs are added after Receivables:

- **Pricing** — items 1 (presentation) and 3.
- **Parties** — items 2 and 4.

Existing tabs are untouched except:

- **Sales, Overview** — KPI labels and the FY calculation (item 1).
- **Data source** — opening/closing reconciliation (item 5) and a link to the
  lineage document (item 6).

### Item 1 — Average rate

`Realised LABSA rate` becomes `Average LABSA rate`; `Acid realised rate` becomes
`Average acid rate`; the Purchases subtitle changes correspondingly.

The defect: `tallyRate(M.labsa, period, 'out')` returns one month's figure, so on
the FY view the KPI shows the latest month and its month-on-month delta. It is
read as an FY average and is not one.

Fixed as:

- **FY to date** — quantity-weighted: `Σ value ÷ Σ quantity` across July to the
  latest month with data.
- **Monthly** — that month's own rate, with the month-on-month delta retained.

*Builder's call, stated:* the FY figure is quantity-weighted rather than a simple
mean of monthly rates. A simple mean gives a 300 MT month the same weight as a
900 MT month and misstates what was actually realised.

The Pricing tab carries both: a monthly series and the FY-to-date figure beside
it, for each of LABSA sale, acid sale, LAB purchase and acid 98% purchase.

### Item 2 — Debtors and creditors

**Sources (Tally, as at 25-Dec-26):**

- Bills Receivable, group Sundry Debtors — 41 bills, ₹14,79,47,169.96
- Bills Payable, group Sundry Creditors-Raw Material — 49 bills, ₹18,66,05,902.30

Creditors are split into two buckets, as requested:

- **LAB & acid** — suppliers whose purchase vouchers hit `LAB Purchase`,
  `Sulphuric Acid 98%` or `DILUTED SULPHURIC ACID 75%`.
- **Other raw materials** — everything else in the group.

*Builder's call, stated:* classification is by purchase ledger rather than by
supplier name, because the name does not reliably say what was supplied. The
mapping is written to an editable file so a supplier can be reassigned without a
code change. Suppliers with no voucher in the register export are listed as
unclassified rather than guessed at.

**Tax split.** The outstandings report gives gross only. Each bill reference is
joined to its sales-register voucher number to take the exact `SALES LABSA`,
`OUTPUT IGST @18%`, `CGST/SGST 9%` and acid-at-5% figures. 30 of the 41 debtor
bills match. The remaining 11 predate the export (four BASANT AGRO bills from
FY 25-26, plus SELZER, CLASSIC, HIMANI, two LOTUS, KHURANA and AADITYA from
Apr–Jun 26); these show gross with the split marked unavailable.

The same join runs on the creditor side, using the purchase register's
`Input Tax Credit CGST / SGST / IGST` columns against the supplier's voucher
number, with the same unavailable marking where a bill predates the export.

Columns: Party · Bill no. · Bill date · Days overdue · Taxable · GST · Total,
with a totals row demonstrating Taxable + GST = Total.

*Builder's call, stated:* these tables show every open bill, including those
dated before July 2026, and so ignore the `FROM_MONTH` cut-off the rest of the
dashboard applies. The point of the tab is to tie to Tally; filtering would make
the total disagree with the ₹14.79 Cr and ₹18.66 Cr that Tally reports.

**Reported, not corrected.** Run on "All Items" rather than by group, both
reports total about ₹21.25 Cr and the same parties appear on both sides for
identical amounts — payments entered without being knocked off against their
bills. Filtering to the proper groups removes most of this. A note on the tab
records it, with the group filter used.

### Item 3 — Seasonal price pattern

Monthly average rate for the four product lines on one chart, plus an index
against each line's FY average so lines of very different magnitude are
comparable.

*Builder's call, stated:* rates are derived from the Tally monthly stock
summaries rather than the registers. The summaries include the journals, credit
notes and debit notes the register exports leave out, so they are the fuller
figure — the acid 98% journals of 318.870 MT and 75.056 MT alone would skew a
register-derived rate for October and November.

*Stated honestly on the tab:* the registers cover July to December, and the
monthly stock summaries reach back to April. Nine months is less than one annual
cycle, so this shows month-on-month price movement, not a demonstrated seasonal
pattern. The label says so.

### Item 4 — Party comparison

Two parties selected from a list, defaulting to the two largest by value.
Compared on: tonnes, value, average rate, invoice count, average days overdue
on open bills, current outstanding, and share of total dispatch. Sales parties
and purchase parties are selectable from their respective registers.

*Builder's call, stated:* "average days to pay" was in the brief but cannot be
computed — nothing available records receipt dates against bills, only invoice
date, due date and days overdue on what is still open. Average days overdue on
open bills is the honest equivalent and is labelled as that, not as payment
behaviour.

### Item 5 — Opening and closing vs Tally

On the Data source tab, one table per stock item (LABSA, LAB, Acid 98%,
Acid 75-98%) by month: opening qty and value, inwards, outwards, closing qty and
value, Tally's own closing, and the difference. A yearly row gives opening at the
start of the period and closing at the latest date.

The "Tally closing" column is the figure transcribed from the live Stock
Summary at 25-Dec-26, not a second reading of the same CSV — otherwise the
difference would be zero by construction and the check would prove nothing.

Each row carries the continuity check `opening + inwards − outwards = closing`,
flagged where it breaks. The known December anomaly — LABSA closing negative
because the month-end production stock journal is not yet posted — surfaces here
as well as in the existing data notes.

### Item 6 — Data lineage document

`docs/DATA-SOURCES.md`, section by section: for every tab and panel, the file,
sheet or Tally report it is built from, the specific columns used, the
transformation applied, and the known caveats. Linked from the Data source tab.

## Verification

- Each transcribed CSV is checked against the control total Tally shows on the
  same screen: ₹14,79,47,169.96 over 41 bills for debtors, ₹18,66,05,902.30 over
  49 bills for raw-material creditors. A file that does not foot to its control
  total is wrong and is not shipped.
- Compiled CSS hash is diffed against the current build to prove styling is
  untouched, as in the previous round.
- Every reconciliation figure on screen is traced back to a Tally screenshot
  taken during transcription.

## What is left to the builder

- Exact component composition of the two new tabs, reusing existing primitives
  (`Kpi`, `DataTable`, chart wrappers) without introducing new styling.
- Shape of the transcribed CSVs, following the conventions of the existing files
  in `public/uploads/tally/`.
- Whether party comparison selects by exact ledger name or by the normalised
  party key already used in `merge.ts`.
- Test coverage for the weighted-average and tax-split joins.
