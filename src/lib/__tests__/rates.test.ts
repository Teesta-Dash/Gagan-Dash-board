import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fyWeightedRate, monthlyRates } from '../analytics';
import { parseTallyMonthly } from '../tally';

const dir = join(process.cwd(), 'public', 'uploads', 'tally');
const read = (n: string) => readFileSync(join(dir, n), 'utf8');
const monthly = () =>
  parseTallyMonthly({
    labsa: read('monthly-labsa.csv'),
    lab: read('monthly-lab.csv'),
    acid98: read('monthly-acid98.csv'),
    acid7598: read('monthly-acid7598.csv'),
  }).monthly;

describe('average rates', () => {
  it('weights the FY rate by quantity, matching Tally\'s own grand total', () => {
    // Tally's Grand Total row for LABSA: 4109.742 MTS out, value 699,911,535.60
    const expected = 699911535.6 / 4109.742;
    expect(fyWeightedRate(monthly().labsa, 'out')).toBeCloseTo(expected, 2);
  });

  it('returns null for a month with no movement instead of NaN', () => {
    const points = monthlyRates(monthly().acid7598, 'out');
    const august = points.find((p) => p.month === '2026-08');
    expect(august?.qty).toBe(0);
    expect(august?.rate).toBeNull();
    expect(points.every((p) => p.rate === null || Number.isFinite(p.rate))).toBe(true);
  });

  it('carries only months with data, not the carried-forward Jan to Mar rows', () => {
    const months = monthlyRates(monthly().labsa, 'out').map((p) => p.month);
    expect(months).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  });

  it('gives no FY rate when nothing moved', () => {
    expect(fyWeightedRate([], 'out')).toBeNull();
  });
});
