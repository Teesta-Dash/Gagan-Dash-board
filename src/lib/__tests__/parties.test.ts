import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { partyTable } from '../parties';
import { parseBills } from '../outstandings';
import { buildTally, normTallyParty } from '../tally';
import type { Txn } from '../types';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (n: string) => readFileSync(join(dir, n), 'utf8');

const txn = (party: string, basic: number): Txn =>
  ({ date: '01-Jul-26', party, item: 'LABSA', qty: 1, rate: basic, basic, kind: 'sales' }) as unknown as Txn;

describe('party table', () => {
  it('accounts for every open bill, matched or not', () => {
    const bills = parseBills(read('bills-payable.csv'), 'payable').filter((b) => b.isTrade);
    const t = partyTable([txn('ARCHIT ORGANOSYS LIMITED', 100)], bills);
    const attached = t.rows.reduce((a, r) => a + r.outstanding, 0);
    const open = bills.reduce((a, b) => a + b.amount, 0);
    expect(attached + t.unmatched.outstanding).toBeCloseTo(open, 2);
  });

  it('names the parties it could not tie to the register', () => {
    const bills = parseBills(read('bills-payable.csv'), 'payable').filter((b) => b.isTrade);
    const t = partyTable([], bills);
    expect(t.unmatched.bills).toBe(bills.length);
    expect(t.unmatched.parties.length).toBeGreaterThan(0);
    expect(t.unmatched.parties[0]).toBe(
      [...bills].sort((a, b) => b.amount - a.amount)[0].party,
    );
  });

  it('counts the open bills it attached to each party', () => {
    const bills = parseBills(read('bills-payable.csv'), 'payable').filter((b) => b.isTrade);
    const t = partyTable(bills.map((b) => txn(b.party, 100)), bills);
    expect(t.rows.reduce((a, r) => a + r.openBills, 0)).toBe(bills.length);
    const satyam = t.rows.find((r) => r.party.includes('SATYAM'));
    expect(satyam!.openBills).toBe(bills.filter((b) => b.party === satyam!.party).length);
  });

  it('reports no unmatched bills when every party is in the register', () => {
    const bills = parseBills(read('bills-payable.csv'), 'payable').filter((b) => b.isTrade);
    const t = partyTable(bills.map((b) => txn(b.party, 100)), bills);
    expect(t.unmatched).toEqual({ bills: 0, outstanding: 0, parties: [] });
  });
});

describe('party name matching against the register', () => {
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
    } as never);

  it('ties a bill to its party when the register spells the name differently', () => {
    // The register's alias table renames "DHANRAJ THAPAR AND SONS" to
    // "Dhanraj Thapar & Sons". The bill keeps Tally's own spelling.
    const t = tally();
    const table = partyTable(t.sales, t.bills.receivable.filter((b) => b.isTrade));
    const row = table.rows.find((r) => /dhanraj/i.test(r.party));
    expect(row).toBeDefined();
    expect(row!.openBills).toBe(3);
    expect(row!.outstanding).toBeCloseTo(16960352, 2);
    expect(table.unmatched.parties.some((p) => /dhanraj/i.test(p))).toBe(false);
  });

  it('does not strand a customer who has vouchers in the register', () => {
    const t = tally();
    const table = partyTable(t.sales, t.bills.receivable.filter((b) => b.isTrade));
    const registerNames = new Set(t.sales.map((s) => s.party.toLowerCase().replace(/[^a-z0-9]/g, '')));
    for (const p of table.unmatched.parties) {
      expect(registerNames.has(normTallyParty(p).toLowerCase().replace(/[^a-z0-9]/g, ''))).toBe(false);
    }
  });
});
