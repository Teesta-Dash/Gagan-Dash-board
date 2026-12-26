import type { BillRow } from './outstandings';
import type { Txn } from './types';

export interface PartyRow {
  party: string;
  qty: number;
  value: number;
  rate: number | null;
  invoices: number;
  outstanding: number;
  /** How many open bills were attached to this party. */
  openBills: number;
  overdue: number | null;
  share: number;
}

export interface UnmatchedBills {
  /** Bills whose party raised no voucher in the register period. */
  bills: number;
  outstanding: number;
  /** Party names, largest outstanding first. */
  parties: string[];
}

export interface PartyTable {
  rows: PartyRow[];
  unmatched: UnmatchedBills;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Register activity by party, with each party's open bills attached. A bill whose
 * party raised no voucher in the register period cannot be attached to a row; it is
 * counted in `unmatched` rather than dropped, so the outstanding column never hides
 * money.
 */
export function partyTable(txns: Txn[], bills: BillRow[]): PartyTable {
  const by = new Map<string, PartyRow>();
  for (const t of txns) {
    const e =
      by.get(t.party) ??
      { party: t.party, qty: 0, value: 0, rate: null, invoices: 0, outstanding: 0, openBills: 0, overdue: null, share: 0 };
    e.qty += t.qty;
    e.value += t.basic;
    e.invoices += 1;
    by.set(t.party, e);
  }

  const rows = [...by.values()];
  const loose: BillRow[] = [];
  for (const b of bills) {
    if (!b.isTrade) continue;
    const nb = norm(b.party);
    let hit = rows.find((p) => norm(p.party) === nb);
    if (!hit) hit = rows.find((p) => norm(p.party).includes(nb) || nb.includes(norm(p.party)));
    if (!hit) {
      loose.push(b);
      continue;
    }
    hit.outstanding += b.amount;
    hit.openBills += 1;
    hit.overdue = Math.max(hit.overdue ?? 0, b.overdueDays);
  }

  const total = rows.reduce((a, p) => a + p.value, 0);
  const byParty = new Map<string, number>();
  for (const b of loose) byParty.set(b.party, (byParty.get(b.party) ?? 0) + b.amount);

  return {
    rows: rows
      .map((p) => ({ ...p, rate: p.qty > 0 ? p.value / p.qty : null, share: total ? p.value / total : 0 }))
      .sort((a, b) => b.value - a.value),
    unmatched: {
      bills: loose.length,
      outstanding: loose.reduce((a, b) => a + b.amount, 0),
      parties: [...byParty.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p),
    },
  };
}
