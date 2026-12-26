import { describe, expect, it } from 'vitest';
// Plain .mjs script, imported for its register() alone.
import { register } from '../../../scripts/import-tally.mjs';

/** 25-Dec-26 as an Excel serial, the form the workbook actually stores. */
const SERIAL = 46381;

const HEAD_NO_TYPE = [
  'Date', 'Particulars', 'Supplier', 'Voucher No.', 'Quantity', 'Rate', 'Gross Total', 'LAB Purchase',
];
const HEAD_WITH_TYPE = [
  'Date', 'Particulars', 'Supplier', 'Voucher Type', 'Voucher No.', 'Quantity', 'Rate', 'Gross Total', 'LAB Purchase',
];

/** Seven padding rows, then the header at index 6, as Tally exports it. */
const sheet = (head: string[], body: unknown[][]) => [[], [], [], [], [], ['1-Jul-2026 to 25-Dec-2026'], head, ...body];

const voucherNoTypeCol = [SERIAL, 'ACME CHEMICALS', 'ACME CHEMICALS', 'P/1', '10.000 MTS', 1000, 1000000, 1000000];
const voucherWithTypeCol = [SERIAL, 'ACME CHEMICALS', 'ACME CHEMICALS', 'Purchase', 'P/1', '10.000 MTS', 1000, 1000000, 1000000];

const dataRow = (csv: string) => csv.trim().split('\n').slice(-1)[0];
const field = (csv: string, name: string) => {
  const lines = csv.trim().split('\n');
  const head = lines[lines.length - 2].split(',');
  return dataRow(csv).split(',')[head.indexOf(name)];
};

describe('register import', () => {
  it('reads an export whose header has no Voucher Type column', () => {
    const { csv, vouchers, grossTotal } = register(sheet(HEAD_NO_TYPE, [voucherNoTypeCol]), 'purchase');
    expect(vouchers).toBe(1);
    expect(grossTotal).toBe(1000000);
    expect(field(csv, 'Voucher No.')).toBe('P/1');
    expect(field(csv, 'Voucher Type')).toBe('Purchase');
    expect(field(csv, 'Supplier')).toBe('ACME CHEMICALS');
    expect(field(csv, 'Gross Total')).toBe('1000000.00');
  });

  it('reads an export whose header already has a Voucher Type column', () => {
    const { csv, vouchers, grossTotal } = register(sheet(HEAD_WITH_TYPE, [voucherWithTypeCol]), 'purchase');
    expect(vouchers).toBe(1);
    expect(grossTotal).toBe(1000000);
    // Before the fix the literal 'Purchase' was written over the voucher number and
    // every later column was read one to the right.
    expect(field(csv, 'Voucher No.')).toBe('P/1');
    expect(field(csv, 'Voucher Type')).toBe('Purchase');
    expect(field(csv, 'Supplier')).toBe('ACME CHEMICALS');
    expect(field(csv, 'Gross Total')).toBe('1000000.00');
  });

  it('gives the same voucher number and gross whichever shape the header has', () => {
    const a = register(sheet(HEAD_NO_TYPE, [voucherNoTypeCol]), 'purchase');
    const b = register(sheet(HEAD_WITH_TYPE, [voucherWithTypeCol]), 'purchase');
    expect(field(b.csv, 'Voucher No.')).toBe(field(a.csv, 'Voucher No.'));
    expect(b.grossTotal).toBe(a.grossTotal);
    expect(b.lastDate).toBe(a.lastDate);
  });
});
