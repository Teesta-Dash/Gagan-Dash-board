import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyTaxSplit, invoiceTaxIndex, parseBills, splitKey } from '../outstandings';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (n: string) => readFileSync(join(dir, n), 'utf8');
const index = () => invoiceTaxIndex(read('sales-register.csv'), read('purchase-register.csv'));
const bills = (side: 'receivable' | 'payable') =>
  applyTaxSplit(parseBills(read(side === 'receivable' ? 'bills-receivable.csv' : 'bills-payable.csv'), side), index()).filter(
    (b) => b.isTrade,
  );

describe('invoice tax split', () => {
  it('splits only the debtor bills that tie to a voucher of the same party', () => {
    const trade = bills('receivable');
    expect(trade).toHaveLength(70);
    expect(trade.filter((b) => b.taxable !== null)).toHaveLength(57);
    expect(trade.filter((b) => b.taxable === null).every((b) => b.gst === null && b.invoiceTotal === null)).toBe(true);
  });

  it('foots taxable + GST against the register own Gross Total on every purchase voucher', () => {
    const off = [...index().entries()]
      .filter(([k]) => k.startsWith('payable|'))
      .flatMap(([k, es]) => es.map((e) => ({ k, diff: e.taxable + e.gst - e.gross, gross: e.gross })))
      .filter((x) => !Number.isFinite(x.gross) || Math.abs(x.diff) > 1);
    expect(off).toEqual([]);
  });

  it('counts the sales vouchers that do not foot rather than hiding them', () => {
    const off = [...index().entries()]
      .filter(([k]) => k.startsWith('receivable|'))
      .flatMap(([, es]) => es)
      .filter((e) => Math.abs(e.taxable + e.gst - e.gross) > 1);
    // Six carry a value in the trailing duplicate "OUTPUT TAX IGST 5%" column that
    // Tally excludes from its own Gross Total. Cause unknown; they are not split.
    expect(off).toHaveLength(6);
    expect(off.every((e) => !e.foots)).toBe(true);
  });

  it('takes the invoice total from the register, not from taxable + GST', () => {
    // SATYAM's SE/2026-27/2663 is an intra-state purchase: dropping SGST left the
    // invoice total at 80,07,739.50 against Tally's own 86,68,929.00.
    const b = bills('payable').find((x) => x.ref === 'SE/2026-27/2663');
    expect(b?.invoiceTotal).toBeCloseTo(8668929, 2);
    expect((b?.taxable ?? 0) + (b?.gst ?? 0)).toBeCloseTo(8668929, 2);
  });

  it('keeps the invoice total above the outstanding on a part-paid bill', () => {
    const b = bills('receivable').find((x) => x.ref === 'GAGAN/26-27/0140');
    expect(b?.invoiceTotal).toBeCloseTo(3452208, 2);
    expect(b?.amount).toBeCloseTo(1, 2);
  });

  it('refuses to split a bill whose reference belongs to another party voucher', () => {
    // Bill ref 139 is MAHAVIR ELECTRIC & HARDWARE, outstanding 1515. Purchase voucher
    // 139 is SHREE SHYAM SOAPS & BIOCHEM, a 69.37 lakh LAB invoice. Different parties.
    const all = applyTaxSplit(parseBills(read('bills-payable.csv'), 'payable'), index());
    const b = all.find((x) => x.ref === '139');
    expect(b?.party).toContain('MAHAVIR');
    expect(b?.amount).toBeCloseTo(1515, 2);
    expect(b?.taxable).toBeNull();
    expect(b?.invoiceTotal).toBeNull();
  });

  it('never shows an outstanding larger than the invoice it is split against', () => {
    const bad = [...bills('receivable'), ...bills('payable')].filter(
      (b) => b.invoiceTotal !== null && b.amount - b.invoiceTotal > 1,
    );
    expect(bad.map((b) => b.ref)).toEqual([]);
  });

  it('keys the index by side so a sales number cannot answer for a purchase bill', () => {
    expect(splitKey('payable', '139')).not.toBe(splitKey('receivable', '139'));
  });
});
