import { describe, it, expect } from 'vitest';
import { Decimal } from 'decimal.js';
import { computeSavingsPct, computePlanSavings } from './plan-savings.util.js';

const d = (v: string): Decimal => new Decimal(v);

describe('computeSavingsPct', () => {
  it.each([
    ['trimestral', '285000', '100000', 5],
    ['semestral', '540000', '100000', 10],
    ['anual', '1000000', '100000', 16],
    ['anual', '852000', '100000', 29],
    ['anual', '1142400', '119000', 20],
  ] as const)('%s %s vs monthly %s gives %i', (period, price, monthly, expected) => {
    expect(computeSavingsPct(period, d(price), d(monthly))).toBe(expected);
  });

  it('returns null when there is zero savings', () => {
    expect(computeSavingsPct('anual', d('1200000'), d('100000'))).toBeNull();
  });

  it('returns null when the period is more expensive than monthly', () => {
    expect(computeSavingsPct('anual', d('1300000'), d('100000'))).toBeNull();
  });

  it('returns null for the monthly period', () => {
    expect(computeSavingsPct('mensual', d('100000'), d('100000'))).toBeNull();
  });

  it('returns null without a monthly price', () => {
    expect(computeSavingsPct('anual', d('1000000'), null)).toBeNull();
  });
});

describe('computePlanSavings', () => {
  it('returns the 4 periods, null when no prices', () => {
    expect(computePlanSavings(undefined)).toEqual({
      mensual: null,
      trimestral: null,
      semestral: null,
      anual: null,
    });
  });
});
