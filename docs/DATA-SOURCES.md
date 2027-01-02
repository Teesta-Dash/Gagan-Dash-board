# Where every figure comes from

Gagan Chemicals operations dashboard, FY 2026-27. Data as at **26 December 2026**.

Everything on screen is parsed in the browser from files in `public/uploads/`. Nothing
is fetched at runtime, and no figure is entered by hand. This document says, section by
section, which file and which columns each panel reads, what is done to them, and what
not to trust.

## The sources

| File | Origin | Covers |
| --- | --- | --- |
| `uploads/tally/sales-register.csv` | TallyPrime → Sales Register | 1-Jul-26 to 26-Dec-26, 300 vouchers |
| `uploads/tally/purchase-register.csv` | TallyPrime → Purchase Register | 1-Jul-26 to 25-Dec-26, 256 vouchers |
| `uploads/tally/monthly-{labsa,lab,acid98,acid7598}.csv` | TallyPrime → Stock Summary → item → Monthly | 1-Jul-26 to 26-Dec-26 |
| `uploads/tally/bills-receivable.csv` | TallyPrime → Outstandings → Receivables | all open, 135 references |
| `uploads/tally/bills-payable.csv` | TallyPrime → Outstandings → Payables | all open, 135 references |
| `uploads/tally/supplier-buckets.json` | hand-maintained | supplier → group overrides |
| `uploads/gagan-chemicals-fy26-27.xls` | operations workbook | report dated 30-Nov-26 |

`scripts/import-tally.mjs` converts a Tally Excel export into those CSVs. It asserts
three control totals on every run and fails if any is missed:

- sales register gross `911,106,539.80`
- trade receivables `160,080,397.96`
- trade payables `175,588,175.80`

### Two traps the importer handles

**Pasted duplicate exports.** The 26-Dec workbook had a second export of 25-Nov–26-Dec
appended below a complete one. Those 64 rows carry an extra `Voucher Type` column, so
every column after it is shifted one to the right, and they repeat vouchers already
present. Taken at face value the sheet totals ₹113.26 Cr against a true ₹91.11 Cr. The
importer detects the shift per row and deduplicates on voucher number *together with*
its date, party and gross — the number alone is not unique, as `21`, `30`, `36`, `44`
and `48` each belong to two different suppliers.

**Dates.** Dates are read as Excel serial numbers. Reading them as date objects produces
local-time values: under Asia/Calcutta, 26-Dec-26 comes back as `2026-12-25T18:29Z`, and
every date imports a day early.

---

## Overview

| Panel | Source | Notes |
| --- | --- | --- |
| LABSA produced / sold, LAB consumed | `monthly-*.csv` inwards and outwards | Tally monthly summary, not the registers |
| Average LABSA rate | `monthly-labsa.csv` outwards value ÷ outwards quantity | Quantity-weighted across July onward. On the FY view there is no month-on-month delta: an FY-to-date value captioned "vs Nov" reads as a December figure |
| Receivables | workbook `Debtors` sheet | **Snapshot dated 30-Nov-26.** See Parties for the Tally position |
| Tank farm, LABSA position | workbook `STOCK` and `Summary` sheets | Dip readings as at the workbook's report date |

## Sales

Built from `sales-register.csv` for voucher-level detail and `monthly-labsa.csv` /
`monthly-acid7598.csv` for monthly totals.

- **Quantity and value** — `Quantity`, `SALES LABSA`, `SULPHURIC ACID 75-98%`.
- **Average rate** — monthly summary value ÷ tonnes. Carriage and insurance are separate
  ledgers and are excluded, so the rate is the clean ex-carriage price.
- **Returns** — the register exports Sales vouchers only. Credit notes are absent, so
  each return the workbook records is added as its own negative line beside the invoice
  it cancels.

## Purchases

From `purchase-register.csv` and `monthly-lab.csv` / `monthly-acid98.csv`.

- **LAB and acid value** — `LAB Purchase`, `Sulphuric Acid 98%`, `DILUTED SULPHURIC ACID 75%`.
- A voucher touching several ledgers is attributed to the largest and the others are
  recorded in its remarks, rather than being dropped.

## Production, Stock & tanks

Batch log and tank dips come from the workbook's `Production` and `STOCK` sheets.
Stock movement comes from the four `monthly-*.csv` files.

## Parties

The only tab built on the Tally outstandings.

| Column | Source |
| --- | --- |
| Party, Bill no., Bill date, Days overdue, Outstanding | `bills-receivable.csv` / `bills-payable.csv` |
| Taxable, GST, Invoice total | joined to the register by voucher number |

**Trade vs non-trade.** Tally's outstandings carry every open reference, not only bills.
A payment entered without being knocked off against its bill stays open on the opposite
side of the ledger. Only `Sales` vouchers count as receivable and only `Purchase`
vouchers as payable; everything else is listed in "Open references that are not trade
bills" rather than dropped. On All Items Tally reports ≈₹22.2 Cr receivable and ≈₹20.6 Cr
payable; ₹9.16 Cr of that is unadjusted references.

**Taxable + GST = Invoice total**, not the outstanding. The invoice total is the
register's own `Gross Total` for the voucher — Tally's figure, not a sum of my own — so
"Taxable + GST = Total" is a check that can fail, and does not hold by definition.
Taxable sums `SALES LABSA`, `SULPHURIC ACID 75-98%`, `Carriage Outward-LABSA GST` and
`Insurance Outward`; GST sums every `OUTPUT …` column. On the purchase side, GST is the
`Input Tax Credit` columns, matched allowing for the doubled spaces Tally writes into
some headers (`Input  Tax Credit -> SGST`) — matching the literal text dropped SGST on
every intra-state purchase and understated creditor GST by ₹97.9 L.

A bill is split only when exactly one voucher **on its own side of the ledger** carries
its reference, that voucher was raised on the same party, its taxable and tax add up to
Tally's gross, and that gross is at least the outstanding. References are not unique:
purchase bill `139` (MAHAVIR ELECTRIC & HARDWARE, ₹1,515) shares its number with a
₹69.4 L LAB invoice to SHREE SHYAM. A bill that fails any of these shows `—`.

Of the 70 trade debtor bills, 57 split. Eleven predate the export (FY 24-25 and 25-26
references from BASANT AGRO, SELZER, CLASSIC, HIMANI and LOTUS); `GAGAN/26-27/0344` is
on KHURANA CHEMICALS while voucher 0344 is on SHANTI CHEMIOCALS-JIND; `GAGAN/26-27/0351`
outstands ₹8.75 L against a ₹3.56 L voucher, so the reference covers more than that
invoice. Of the 57, 11 are part-paid with ₹1.51 Cr already received, so for those the
outstanding is below the invoice total.

Six sales vouchers (`0230`, `0233`, `0271`, `0272`, `0322`, `0324`) carry a value in the
trailing duplicate `OUTPUT TAX  IGST 5%` column that Tally excludes from its own Gross
Total, so taxable + GST runs ₹33k–41k above the gross. **I could not determine why**;
none is currently an open bill, and they are counted as not footing rather than split.
`APCe Chemicals` bills (6, ₹39.1 L) match vouchers on `APCe Constructive Engineering` —
plausibly one business under two ledgers, but unconfirmed, so they show `—`. Someone
with Tally open should settle these seven.

**Creditor groups.** A supplier is classified by what they actually invoiced, not by
name: `lab-acid` when their value in the LAB and acid ledgers is at least their value in
the others, `other-raw` when it is less, `unclassified` when they have no voucher in the
register at all. 65 bills (₹16.01 Cr) are LAB & acid, 4 (₹1.93 L) other raw materials,
and 22 (₹1.53 Cr) unclassified — mostly engineering and hardware suppliers with 2024-25
bills. Override any of them in `supplier-buckets.json`, keyed by exact party name.

**Party comparison** aggregates the register, so a party with no voucher in Jul–Dec has
no row to hang its bills on. Those bills are not dropped: the count, total and party
names appear beneath the table (suppliers 22 bills / ₹1.53 Cr, customers 9 / ₹12.98 L).

**Opening and closing** walks opening + inwards − outwards against the closing in the
same Tally row, which tests the register's internal continuity — not agreement with a
second, independent reading. Only LABSA's closing was transcribed off the live Stock
Summary (−912.761 MT at 26-Dec-26); the other three say so rather than comparing a file
with itself and calling the zero difference a check.

## Pricing

From the four `monthly-*.csv` files, not the registers — the summaries include the
journals, credit notes and debit notes the registers leave out.

- **FY to date** — Σ value ÷ Σ quantity over months with movement.
- **vs FY** — that month's rate against the product's own FY average, as a fraction.
- A month with no movement shows no rate, never a zero.
- Six months is less than one annual cycle, so this is month-on-month movement and
  cannot demonstrate a seasonal pattern.

## Data source

- **Checks against Tally** — register vouchers against the monthly summary, month by month.
- **Opening and closing** — `opening + inwards − outwards = closing` walked per item per
  month, opening taken from Tally's own opening for the period.

---

## What is currently wrong in the data

Neither of these is a dashboard fault; both are reported rather than smoothed over.

1. **December production is not journalised.** Tally books a month's LABSA production as
   one stock journal dated the last day of the month, consuming LAB and acid 98% on the
   same voucher. It has not been entered, so December shows 1,097.070 MT dispatched
   against no production and LABSA closes at **−912.761 MT / −₹18.11 Cr**. LAB and acid
   98% are correspondingly overstated. Every December stock and margin figure is affected.

2. **Registers exclude several voucher types.** Journals, stock journals, credit notes
   and debit notes move stock but are not in the two register exports, so the monthly
   summary is the fuller figure. This period: acid 98% inwards journals `OCT-26`
   (318.870 MT) and `NOV-26` (75.056 MT); LAB shortage debit notes `DN/26-27/8`–`11`
   (0.450 MT in December); LABSA credit notes of 29.630 MT in September and 29.930 MT in
   November.

Also worth knowing: acid 75-98% shows 420.147 MT received in August with no issues that
month, then 1,551.018 MT issued in September. It nets across the two months but August
alone is wrong.

## Refreshing

1. Export from TallyPrime: Sales Register, Purchase Register, the four monthly stock
   summaries, Bills Receivable and Bills Payable, into one workbook.
2. `node scripts/import-tally.mjs <workbook.xlsx>`
3. Update the control totals in that script to the new period's figures.
4. `npm test` — the data tests assert the totals.
5. Commit and push; the Pages workflow rebuilds.

For the operations workbook, either replace `public/uploads/gagan-chemicals-fy26-27.xls`
or drop a new file into **Load workbook** on the Data source tab. Base64-encoded
workbooks are decoded automatically.
