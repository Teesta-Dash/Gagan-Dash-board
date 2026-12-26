import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseBills } from '../outstandings';
import { applyBuckets, bucketFromRegister } from '../supplierBuckets';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (n: string) => readFileSync(join(dir, n), 'utf8');
const map = () => bucketFromRegister(read('purchase-register.csv'));
const trade = () => parseBills(read('bills-payable.csv'), 'payable').filter((b) => b.isTrade);
const bucketed = (overrides = {}) => applyBuckets(trade(), map(), overrides);
const only = (b: string, rows = bucketed()) => rows.filter((r) => r.bucket === b);
const total = (rows: { amount: number }[]) => rows.reduce((a, r) => a + r.amount, 0);

describe('supplier buckets', () => {
  it('puts LAB and acid suppliers in their own bucket', () => {
    expect(only('lab-acid')).toHaveLength(65);
    expect(total(only('lab-acid'))).toBeCloseTo(160070552.8, 2);
  });

  it('separates the other raw-material suppliers', () => {
    expect(only('other-raw')).toHaveLength(4);
    expect(total(only('other-raw'))).toBeCloseTo(192850.0, 2);
  });

  it('marks suppliers absent from the register unclassified rather than guessing', () => {
    expect(only('unclassified')).toHaveLength(22);
    expect(total(only('unclassified'))).toBeCloseTo(15324773.0, 2);
  });

  it('honours a manual override without dropping any bill', () => {
    const rows = bucketed({ 'SHRI TECHNO ENGINEERING COMAPNY': 'other' });
    expect(rows).toHaveLength(trade().length);
    expect(rows.filter((r) => r.party === 'SHRI TECHNO ENGINEERING COMAPNY').every((r) => r.bucket === 'other')).toBe(true);
    expect(only('unclassified', rows)).toHaveLength(20);
  });

  it('never loses or duplicates a bill', () => {
    const rows = bucketed();
    expect(rows).toHaveLength(trade().length);
    expect(total(rows)).toBeCloseTo(total(trade()), 2);
    expect(rows.every((r) => r.bucket !== null)).toBe(true);
  });
});
