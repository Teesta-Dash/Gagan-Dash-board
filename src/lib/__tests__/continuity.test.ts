import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { continuity } from '../analytics';
import { parseTallyMonthly } from '../tally';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (n: string) => readFileSync(join(dir, n), 'utf8');
const parsed = () =>
  parseTallyMonthly({
    labsa: read('monthly-labsa.csv'),
    lab: read('monthly-lab.csv'),
    acid98: read('monthly-acid98.csv'),
    acid7598: read('monthly-acid7598.csv'),
  });

describe('stock continuity', () => {
  it('ties opening + inwards - outwards to closing for every month', () => {
    const p = parsed();
    for (const key of ['labsa', 'lab', 'acid98', 'acid7598'] as const) {
      const rows = continuity(p.monthly[key], p.opening[key].qty);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.filter((r) => r.breaks)).toHaveLength(0);
    }
  });

  it('carries December LABSA through as a negative rather than clamping it', () => {
    const p = parsed();
    const dec = continuity(p.monthly.labsa, p.opening.labsa.qty).find((r) => r.month === '2026-12');
    expect(dec?.closeQty).toBeCloseTo(-912.761, 3);
    expect(dec?.expectedQty).toBeCloseTo(-912.761, 3);
    expect(dec?.inQty).toBe(0);
  });

  it('opens each month at the previous month\'s close', () => {
    const p = parsed();
    const rows = continuity(p.monthly.labsa, p.opening.labsa.qty);
    expect(rows[0].openQty).toBeCloseTo(p.opening.labsa.qty, 3);
    for (let i = 1; i < rows.length; i++) expect(rows[i].openQty).toBeCloseTo(rows[i - 1].closeQty, 3);
  });
});
