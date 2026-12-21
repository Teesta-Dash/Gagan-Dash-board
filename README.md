# Gagan-Dash-board

Operations dashboard for **Gagan Chemicals Pvt Ltd.** — FY 2026-27.

Live site: https://teesta-dash.github.io/Gagan-Dash-board/

## What it shows

A single-page dashboard built in the browser from two sources:

- **TallyPrime exports** (`public/uploads/tally/`) — the sales register, the purchase
  register and four monthly stock summaries (LABSA 90%, LAB, sulphuric acid 98%,
  sulphuric acid 75-98%). These drive sales, purchases and all stock movement.
- **The operations workbook** (`public/uploads/gagan-chemicals-fy26-27.xls`) — orders,
  the daily batch log, tank dip readings and debtors.

Tabs: Overview, Sales, Purchases, Production, Stock & tanks, Orders, Receivables,
Ledger and Data source. The **Data source** tab reconciles every figure against Tally
and lists the differences rather than hiding them.

Period covered: 1-Jul-26 to 21-Dec-26.

## Known data caveats

These are properties of the Tally exports, not bugs in the dashboard. The Data source
tab reports each one.

- **The register exports carry only `Sales` and `Purchase` vouchers.** Journals, stock
  journals, credit notes and debit notes move stock but are absent, so the monthly
  stock summary is the fuller figure. This period that accounts for acid 98% inwards
  (journals `OCT-26` 318.870 MT and `NOV-26` 75.056 MT), LAB inwards (shortage debit
  notes `DN/26-27/8`–`11`, 0.450 MT in December) and LABSA dispatches (credit notes of
  29.630 MT in September and 29.930 MT in November).
- **Production is journalised at month end.** Tally books a whole month of LABSA
  production as one stock journal dated the last day of the month, consuming LAB and
  acid 98% on the same voucher. Until it is posted, the month shows dispatches against
  no production — which is why December reads a negative LABSA balance.
- **FY-to-date means July onwards.** The exports start 1-Jul-26; Tally also holds
  April–June movement that is outside these files.

## Running it locally

```bash
npm install
npm run dev
```

## Deployment

`.github/workflows/deploy.yml` builds and deploys to GitHub Pages on every push to
`main`. It sets `VITE_BASE` from the repository name, so the project sub-path is
handled automatically and nothing needs editing if the repo is renamed.

To enable it once: **Settings → Pages → Build and deployment → Source → GitHub Actions**.

### Asset paths

The build resolves data files against `import.meta.env.BASE_URL`, so the same source
tree serves the site root, a Pages project sub-path, or a relative-path host:

| Target | Command |
| --- | --- |
| Local dev / site root | `npm run build` |
| GitHub Pages project site | `VITE_BASE=/Gagan-Dash-board/ npm run build` |
| Relative-path host | `VITE_BASE=./ npm run build` |

`public/uploads/gagan-chemicals-fy26-27.xls.txt` is a base64 copy of the workbook, for
hosts that refuse to serve a `.xls` extension. Point at it with
`VITE_WORKBOOK_FILE=uploads/gagan-chemicals-fy26-27.xls.txt`; the parser decodes base64
input transparently.

## Refreshing the data

Re-export from TallyPrime for the new period and replace the files in
`public/uploads/tally/`, keeping the same filenames. Drop in a newer operations
workbook via the **Load workbook** control on the Data source tab, or replace
`public/uploads/gagan-chemicals-fy26-27.xls` and rebuild.
