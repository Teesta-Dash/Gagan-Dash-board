import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nonTradeByType, parseBills, tradeTotal } from '../outstandings';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const receivable = () => parseBills(readFileSync(join(dir, 'bills-receivable.csv'), 'utf8'), 'receivable');
const payable = () => parseBills(readFileSync(join(dir, 'bills-payable.csv'), 'utf8'), 'payable');

describe('parseBills', () => {
  it('marks the 70 Sales vouchers on the receivable side as trade', () => {
    expect(receivable().filter((b) => b.isTrade)).toHaveLength(70);
  });

  it('foots trade receivables to the Tally control total', () => {
    expect(tradeTotal(receivable())).toBeCloseTo(160080397.96, 2);
  });

  it('foots trade payables to the Tally control total', () => {
    expect(tradeTotal(payable())).toBeCloseTo(175588175.8, 2);
  });

  it('reports the non-trade references that inflate the Tally totals', () => {
    const by = nonTradeByType(receivable());
    expect(by.find((r) => r.type === 'Journal')?.count).toBe(29);
    expect(by.find((r) => r.type === 'Payment')?.count).toBe(30);
  });

  it('counts a Purchase voucher as trade only on the payable side', () => {
    expect(receivable().filter((b) => b.voucherType === 'Purchase').every((b) => !b.isTrade)).toBe(true);
    expect(payable().filter((b) => b.voucherType === 'Purchase').every((b) => b.isTrade)).toBe(true);
  });
});
