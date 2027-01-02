import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildTally } from '../tally';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (n: string) => readFileSync(join(dir, n), 'utf8');

const tally = () =>
  buildTally({
    sales: read('sales-register.csv'),
    purchases: read('purchase-register.csv'),
    labsa: read('monthly-labsa.csv'),
    lab: read('monthly-lab.csv'),
    acid98: read('monthly-acid98.csv'),
    acid7598: read('monthly-acid7598.csv'),
    billsReceivable: read('bills-receivable.csv'),
    billsPayable: read('bills-payable.csv'),
    supplierBuckets: read('supplier-buckets.json'),
  });

describe('buildTally carries the outstandings through', () => {
  it('exposes trade receivables footing to the Tally control total', () => {
    const trade = tally().bills.receivable.filter((b) => b.isTrade);
    expect(trade).toHaveLength(70);
    expect(trade.reduce((a, b) => a + b.amount, 0)).toBeCloseTo(160080397.96, 2);
  });

  it('exposes trade payables already bucketed', () => {
    const trade = tally().bills.payable.filter((b) => b.isTrade);
    expect(trade).toHaveLength(91);
    expect(trade.every((b) => b.bucket !== null)).toBe(true);
    expect(trade.filter((b) => b.bucket === 'lab-acid')).toHaveLength(65);
  });

  it('attaches the invoice tax split to the bills that have one', () => {
    const split = tally().bills.receivable.filter((b) => b.isTrade && b.taxable !== null);
    // 70 trade bills: 57 tie to a voucher in the register. 11 predate the export;
    // 0344 names another party's voucher and 0351 outstands more than its gross.
    expect(split).toHaveLength(57);
    expect(split.every((b) => b.amount <= (b.invoiceTotal ?? 0) + 1)).toBe(true);
  });

  it('survives a malformed supplier-buckets override file', () => {
    const t = buildTally({
      sales: read('sales-register.csv'),
      purchases: read('purchase-register.csv'),
      labsa: read('monthly-labsa.csv'),
      lab: read('monthly-lab.csv'),
      acid98: read('monthly-acid98.csv'),
      acid7598: read('monthly-acid7598.csv'),
      billsReceivable: read('bills-receivable.csv'),
      billsPayable: read('bills-payable.csv'),
      supplierBuckets: 'not json at all',
    });
    expect(t.bills.payable.filter((b) => b.isTrade)).toHaveLength(91);
  });
});
