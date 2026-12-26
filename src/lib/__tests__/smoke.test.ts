import { describe, expect, it } from 'vitest';
import { sum } from '../analytics';

describe('test harness', () => {
  it('runs and can import from src/lib', () => {
    expect(sum([1, 2, 3])).toBe(6);
  });
});
