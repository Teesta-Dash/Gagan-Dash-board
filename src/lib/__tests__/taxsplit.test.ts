import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyTaxSplit, invoiceTaxIndex, parseBills } from '../outstandings';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (n: string) => readFileSync(join(dir, n), 'utf8');
const index = () => invoiceTaxIndex(read('sales-register.csv'), read('purchase-register.csv'));
const debtors = () => applyTaxSplit(parseBills(read('bills-receivable.csv'), 'receivable'), index()).filter((b) => b.isTrade);

describe('invoice tax split', () => {
  it('splits the 59 debtor bills whose invoice is in the register', () => {
    const split = debtors().filter((b) => b.taxable !== null);
    expect(split).toHaveLength(59);
    expect(split.reduce((a, b) => a + b.amount, 0)).toBeCloseTo(148498353.0, 2);
  });

  it('leaves the 11 bills that predate the export unsplit rather than guessing', () => {
    const unsplit = debtors().filter((b) => b.taxable === null);
    expect(unsplit).toHaveLength(11);
    expect(unsplit.every((b) => b.gst === null && b.invoiceTotal === null)).toBe(true);
  });

  it('makes taxable + GST equal the invoice total to the rupee', () => {
    for (const b of debtors()) {
      if (b.taxable === null) continue;
      expect(Math.abs(b.taxable + (b.gst ?? 0) - (b.invoiceTotal ?? 0))).toBeLessThan(1);
    }
  });

  it('sums every row of a voucher rather than taking the first', () => {
    // GAGAN/26-27/0066 carries two LABSA lines totalling 208760 taxable.
    expect(index().get('GAGAN/26-27/0066')?.taxable).toBeCloseTo(208760, 2);
  });

  it('keeps the invoice total above the outstanding on a part-paid bill', () => {
    const b = debtors().find((x) => x.ref === 'GAGAN/26-27/0140');
    expect(b?.invoiceTotal).toBeCloseTo(3452208, 2);
    expect(b?.amount).toBeCloseTo(1, 2);
  });
});
