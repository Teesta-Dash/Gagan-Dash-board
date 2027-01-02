#!/usr/bin/env node
/**
 * Convert a TallyPrime Excel export into the CSVs the dashboard loads.
 *
 * Two traps this handles, both found in the 26-Dec-26 export:
 *
 * 1. A sheet can hold more than one export pasted together. The second block
 *    carried an extra "Voucher Type" column, so every column after it sits one
 *    to the right. Shift is therefore detected per row, not per sheet.
 * 2. Those appended rows were exact duplicates. Vouchers are deduplicated by
 *    voucher number, keeping the first occurrence, and the result is asserted
 *    against a known control total.
 *
 * Usage: node scripts/import-tally.mjs <workbook.xlsx>
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'uploads', 'tally');

const VOUCHER_TYPES = new Set([
  'Sales', 'Purchase', 'Credit Note', 'Debit Note', 'Journal', 'Receipt', 'Payment', 'Contra',
]);

const HEAD = [
  'Gagan Chemicals Pvt Ltd.',
  'KHASRA NO 3938 VILLAGE -GANGRAR',
  'CHITTOGARH-312901',
  'CIN: U46691DL1988PTC034470',
];

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const pad2 = (n) => String(n).padStart(2, '0');
/* Dates are read as Excel serials, never as Date objects: cellDates:true builds a
   Date in local time, and under a non-UTC TZ 26-Dec-26 comes back as 2026-12-25T18:29Z,
   so both getDate() and getUTCDate() answer 25. parse_date_code has no timezone. */
const fmtDate = (v) => {
  if (typeof v !== 'number') return '';
  // 25569 = days between the Excel epoch (1899-12-30) and 1970-01-01.
  const d = new Date(Math.round((v - 25569) * 86400000));
  return `${pad2(d.getUTCDate())}-${MONTHS[d.getUTCMonth()]}-${String(d.getUTCFullYear()).slice(2)}`;
};
const isDate = (v) => typeof v === 'number';
const money = (v) => (typeof v === 'number' ? v.toFixed(2) : '');
const qty = (v, unit = 'MTS') => (typeof v === 'number' ? `${v.toFixed(3)} ${unit}` : '');

const esc = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (cells, width) => {
  const row = cells.slice();
  while (row.length < width) row.push('');
  return row.map(esc).join(',');
};

function sheetRows(wb, name) {
  const ws = wb.Sheets[name];
  if (!ws) throw new Error(`sheet not found: ${name}`);
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
}

/** A voucher row's column offset: 1 when this row carries a Voucher Type column. */
const rowHasType = (r) => typeof r[3] === 'string' && VOUCHER_TYPES.has(r[3].trim());
/** A voucher row's shift relative to the sheet's own header, which may itself carry
 *  a Voucher Type column. Negative when the header has it and the row does not. */
const offsetOf = (r, headerHasType = false) => (rowHasType(r) ? 1 : 0) - (headerHasType ? 1 : 0);

/* ------------------------------------------------------------------ registers */

export function register(rows, kind) {
  const period = String(rows[5]?.[0] ?? '').trim();
  const header = rows[6].map((c) => (c === null ? '' : String(c).trim()));
  const hasType = header.some((h) => h.toLowerCase() === 'voucher type');
  const base = header.indexOf('Voucher No.');
  const col = (name) => {
    const i = header.findIndex((h) => h.toLowerCase() === name.toLowerCase());
    return i;
  };
  // Emitted header always carries Voucher Type, matching the files already in the repo.
  const emitted = hasType
    ? header
    : [...header.slice(0, base), 'Voucher Type', ...header.slice(base)];
  const width = emitted.length;
  /* Where Voucher Type sits in the emitted row, and how an emitted column maps back
     to the source. When the source header already carries Voucher Type the two line
     up one-to-one; otherwise everything from Voucher No. on is one to the left. */
  const typeCol = hasType ? col('Voucher Type') : base;
  const srcOf = (c) => (hasType ? c : c < base ? c : c - 1);
  const srcQty = col('Quantity');
  const emittedQty = hasType || srcQty < base ? srcQty : srcQty + 1;

  const iGross = col('Gross Total');
  const out = [];
  const seen = new Set();
  let skipping = false;
  let vouchers = 0;
  let grossTotal = 0;
  let lastDate = '';

  for (let i = 7; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((c) => c === null || c === '')) continue;
    const label = typeof r[1] === 'string' ? r[1].trim() : '';
    if (label.toLowerCase().startsWith('grand total')) break;

    if (isDate(r[0])) {
      const off = offsetOf(r, hasType);
      const vno = String(r[base + off] ?? '').trim();
      /* Voucher numbers are not unique on their own — '21', '30', '36', '44' and '48'
         are each used by both SHREE SHYAM and NAINA ENTERPRISES on different dates.
         Identity is the number with its date, party and gross. */
      const key = [vno, fmtDate(r[0]), String(r[2] ?? '').trim(), r[iGross + off]].join('|');
      if (seen.has(key)) { skipping = true; continue; }
      seen.add(key);
      skipping = false;
      vouchers++;
      lastDate = fmtDate(r[0]);
      const g = r[iGross + off];
      if (typeof g === 'number') grossTotal += g;

      const cells = [];
      for (let c = 0; c < width; c++) {
        if (c === typeCol) { cells.push(kind === 'sales' ? 'Sales' : 'Purchase'); continue; }
        const src = srcOf(c);
        const v = r[src + off];
        if (c === emittedQty) cells.push(qty(v));
        else if (typeof v === 'number') cells.push(c >= base ? money(v) : String(v));
        else cells.push(isDate(v) ? fmtDate(v) : v ?? '');
      }
      cells[0] = fmtDate(r[0]);
      out.push(line(cells, width));
    } else {
      if (skipping) continue;
      // item sub-row: name, quantity, rate — shifted the same way as its voucher
      const prev = out.length ? 0 : 0;
      const off = typeof r[9] === 'number' && typeof r[8] !== 'number' ? 1 : 0;
      const cells = new Array(width).fill('');
      cells[1] = label;
      const q = r[8 + off];
      const rate = r[9 + off];
      const qi = emitted.findIndex((h) => h.toLowerCase() === 'quantity');
      const ri = emitted.findIndex((h) => h.toLowerCase() === 'rate');
      if (typeof q === 'number') cells[qi] = qty(q);
      if (typeof rate === 'number') cells[ri] = money(rate);
      void prev;
      out.push(line(cells, width));
    }
  }

  const title = kind === 'sales' ? 'Sales Register' : 'Purchase Register';
  const body = [
    ...HEAD.map((h) => line([h], width)),
    line([title], width),
    line([period], width),
    line(emitted, width),
    ...out,
  ];
  return { csv: body.join('\n') + '\n', vouchers, grossTotal, lastDate };
}

/* ------------------------------------------------------------- monthly stock */

function monthly(rows, itemName) {
  const period = String(rows[6]?.[0] ?? '').trim();
  const width = 7;
  const out = [];
  for (let i = 12; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const label = r[0] === null || r[0] === undefined ? '' : String(r[0]).trim();
    if (!label) continue;
    out.push(line([label, qty(r[1]), money(r[2]), qty(r[3]), money(r[4]), qty(r[5]), money(r[6])], width));
    if (label.toLowerCase().startsWith('grand total')) break;
  }
  const body = [
    ...HEAD.map((h) => line([h], width)),
    line([itemName], width),
    line(['Monthly Summary'], width),
    line([period], width),
    line(['', itemName], width),
    line(['', 'Gagan Chemicals Pvt Ltd.'], width),
    line(['Particulars', period], width),
    line(['', 'Inwards', '', 'Outwards', '', 'Closing Balance', ''], width),
    line(['', 'Quantity', 'Value', 'Quantity', 'Value', 'Quantity', 'Value'], width),
    ...out,
  ];
  return body.join('\n') + '\n';
}

/* ---------------------------------------------------------------- bills */

function bills(rows, title) {
  const period = String(rows[5]?.[0] ?? '').trim();
  const header = ['Date', 'Ref No.', 'Party', 'Voucher Type', 'Pending Amount', 'Due On', 'Overdue Days'];
  const width = header.length;
  const out = [];
  let cur = null;
  let total = 0;
  for (let i = 8; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const party = typeof r[2] === 'string' ? r[2].trim() : '';
    const pending = r[6];
    if (typeof pending === 'number' && party) {
      cur = {
        date: fmtDate(r[0]),
        ref: String(r[1] ?? '').trim(),
        party,
        type: '',
        amount: pending,
        due: fmtDate(r[7]),
        // Tally writes the age as a string ('967'), not a number.
        overdue: r[8] === null || r[8] === undefined || r[8] === '' ? '' : String(Number(r[8]) || 0),
      };
      total += pending;
      out.push(cur);
    } else if (cur && party && VOUCHER_TYPES.has(party) && !cur.type) {
      cur.type = party;
    }
  }
  const body = [
    ...HEAD.map((h) => line([h], width)),
    line([title], width),
    line([period], width),
    line(header, width),
    ...out.map((b) => line([b.date, b.ref, b.party, b.type, money(b.amount), b.due, b.overdue], width)),
  ];
  return { csv: body.join('\n') + '\n', count: out.length, total, rows: out };
}

/* ---------------------------------------------------------------- main */

/* Run only as a script; the test suite imports `register` directly. */
if (process.argv[1] && process.argv[1].endsWith('import-tally.mjs')) {
  const src = process.argv[2];
  if (!src) { console.error('usage: node scripts/import-tally.mjs <workbook.xlsx>'); process.exit(1); }
  const wb = XLSX.read(readFileSync(src), { type: 'buffer', cellDates: false });
  mkdirSync(OUT, { recursive: true });

  const sales = register(sheetRows(wb, 'Sales Register'), 'sales');
  const purch = register(sheetRows(wb, 'Purchase Register'), 'purchase');

  const stock = [
    ['LABSA', 'monthly-labsa.csv', 'LABSA 90% /SULPHONIC ACID'],
    ['LAB', 'monthly-lab.csv', 'LAB (linear alkaline benzene)'],
    ['Sulphric Acid-98%', 'monthly-acid98.csv', 'SULPHURIC ACID 98%'],
    ['Sulphric Acid-75-98%', 'monthly-acid7598.csv', 'Sulphuric Acid 75-98%'],
  ];
  const stockCsv = stock.map(([sheet, file, name]) => [file, monthly(sheetRows(wb, sheet), name)]);

  const br = bills(sheetRows(wb, 'BR'), 'Bills Receivable');
  const bp = bills(sheetRows(wb, 'BP'), 'Bills Payable');
  const trade = (b, t) => b.rows.filter((r) => r.type === t);
  const sum = (rs) => rs.reduce((a, r) => a + r.amount, 0);
  const brSales = trade(br, 'Sales');
  const bpBuy = trade(bp, 'Purchase');

  /* Control totals run BEFORE anything is written. A mismatch means the export changed
     shape again, and half-converted CSVs left in public/uploads/tally would be picked
     up by the next build as if they were good. */
  let failed = 0;
  const check = (what, got, want) => {
    if (Math.abs(got - want) > 0.005) {
      console.error(`CONTROL TOTAL FAILED: ${what} got ${got.toFixed(2)}, expected ${want.toFixed(2)}`);
      failed++;
    } else console.log(`ok  ${what} = ${got.toFixed(2)}`);
  };
  check('sales register gross', sales.grossTotal, 911106539.8);
  check('trade receivables', sum(brSales), 160080397.96);
  check('trade payables', sum(bpBuy), 175588175.8);
  if (failed) {
    console.error(`\n${failed} control total(s) failed — nothing written. Check the export's shape before retrying.`);
    process.exit(1);
  }

  writeFileSync(join(OUT, 'sales-register.csv'), sales.csv);
  writeFileSync(join(OUT, 'purchase-register.csv'), purch.csv);
  console.log(`sales-register.csv    ${sales.vouchers} vouchers, gross ${sales.grossTotal.toFixed(2)}, to ${sales.lastDate}`);
  console.log(`purchase-register.csv ${purch.vouchers} vouchers, gross ${purch.grossTotal.toFixed(2)}, to ${purch.lastDate}`);
  for (const [file, csv] of stockCsv) {
    writeFileSync(join(OUT, file), csv);
    console.log(`${file} written`);
  }
  writeFileSync(join(OUT, 'bills-receivable.csv'), br.csv);
  writeFileSync(join(OUT, 'bills-payable.csv'), bp.csv);
  console.log(`bills-receivable.csv  ${br.count} bills; trade ${brSales.length} = ${sum(brSales).toFixed(2)}`);
  console.log(`bills-payable.csv     ${bp.count} bills; trade ${bpBuy.length} = ${sum(bpBuy).toFixed(2)}`);
}
