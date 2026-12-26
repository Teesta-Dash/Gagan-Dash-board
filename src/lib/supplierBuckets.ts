import type { BillRow, Bucket } from './outstandings';
import { parseCsv } from './tally';

const clean = (v: string | undefined) => (v ?? '').trim();
const money = (v: string | undefined) => {
  const n = Number(clean(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Ledgers that mean the supplier sold us LAB or acid. */
const LAB_ACID = /^(lab purchase|sulphuric acid 98%|diluted sulphuric acid 75%)$/;
/** Ledgers that mean some other input. */
const OTHER_RAW = /barrels|packing|store|laboratory|printing/;

/**
 * Classify suppliers by what they actually invoiced rather than by name — a name
 * does not say what was supplied, and several of these suppliers trade in more
 * than one thing. A supplier with no voucher in the register cannot be classified
 * from it, and is reported as such rather than guessed at.
 */
export function bucketFromRegister(purchaseCsv: string): Map<string, Bucket> {
  const rows = parseCsv(purchaseCsv);
  const h = rows.findIndex((r) => clean(r[0]).toLowerCase() === 'date');
  const out = new Map<string, Bucket>();
  if (h < 0) return out;

  const head = rows[h].map((c) => clean(c).toLowerCase());
  const iSup = head.indexOf('supplier');
  if (iSup < 0) return out;
  const labAcid = head.map((c, i) => (LAB_ACID.test(c) ? i : -1)).filter((i) => i >= 0);
  const otherRaw = head.map((c, i) => (OTHER_RAW.test(c) ? i : -1)).filter((i) => i >= 0);

  const tally = new Map<string, { la: number; ot: number }>();
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    const sup = clean(r[iSup]);
    if (!sup) continue;
    const e = tally.get(norm(sup)) ?? { la: 0, ot: 0 };
    e.la += labAcid.reduce((a, c) => a + money(r[c]), 0);
    e.ot += otherRaw.reduce((a, c) => a + money(r[c]), 0);
    tally.set(norm(sup), e);
  }
  for (const [key, v] of tally) out.set(key, v.la >= v.ot ? 'lab-acid' : 'other-raw');
  return out;
}

/** Attach a bucket to every payable. Overrides are keyed by exact party name. */
export function applyBuckets(
  bills: BillRow[],
  map: Map<string, Bucket>,
  overrides: Record<string, Bucket> = {},
): BillRow[] {
  return bills.map((b) => {
    const override = overrides[b.party];
    if (override) return { ...b, bucket: override };
    const key = norm(b.party);
    let bucket = map.get(key);
    if (!bucket) {
      for (const [k, v] of map) {
        if (k && (k.includes(key) || key.includes(k))) {
          bucket = v;
          break;
        }
      }
    }
    return { ...b, bucket: bucket ?? 'unclassified' };
  });
}
