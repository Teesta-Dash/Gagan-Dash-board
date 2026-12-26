import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../tally';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (name: string) => parseCsv(readFileSync(join(dir, name), 'utf8'));

/** Rows of a bills CSV, located by the header row whose first cell is 'Date'. */
function billRows(name: string) {
  const rows = read(name);
  const h = rows.findIndex((r) => (r[0] ?? '').trim() === 'Date');
  const head = rows[h].map((c) => (c ?? '').trim());
  const iType = head.indexOf('Voucher Type');
  const iAmt = head.indexOf('Pending Amount');
  return rows.slice(h + 1).filter((r) => (r[0] ?? '').trim()).map((r) => ({
    type: (r[iType] ?? '').trim(),
    amount: Number((r[iAmt] ?? '0').replace(/,/g, '')),
  }));
}

describe('refreshed Tally data files', () => {
  it('bills-receivable carries 70 trade sales bills footing to the Tally control total', () => {
    const sales = billRows('bills-receivable.csv').filter((r) => r.type === 'Sales');
    expect(sales).toHaveLength(70);
    expect(sales.reduce((a, b) => a + b.amount, 0)).toBeCloseTo(160080397.96, 2);
  });

  it('bills-payable carries 91 trade purchase bills footing to the Tally control total', () => {
    const buys = billRows('bills-payable.csv').filter((r) => r.type === 'Purchase');
    expect(buys).toHaveLength(91);
    expect(buys.reduce((a, b) => a + b.amount, 0)).toBeCloseTo(175588175.8, 2);
  });

  it('keeps the overdue age on each bill', () => {
    const rows = read('bills-receivable.csv');
    const h = rows.findIndex((r) => (r[0] ?? '').trim() === 'Date');
    const head = rows[h].map((c) => (c ?? '').trim());
    const i = head.indexOf('Overdue Days');
    const ages = rows.slice(h + 1).filter((r) => (r[0] ?? '').trim()).map((r) => Number((r[i] ?? '').trim()));
    // Tally ages the oldest open reference at 967 days; nothing should be blank.
    expect(ages.every((a) => Number.isFinite(a))).toBe(true);
    expect(Math.max(...ages)).toBe(967);
  });

  it('sales register runs to 26-Dec-26', () => {
    const rows = read('sales-register.csv');
    const dates = rows.map((r) => (r[0] ?? '').trim()).filter((d) => /^\d{1,2}-[A-Za-z]{3}-\d{2}$/.test(d));
    expect(dates[dates.length - 1]).toBe('26-Dec-26');
  });
});
