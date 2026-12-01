import { describe, expect, it } from 'vitest';
import { computeDaysRemaining, isLowerTier, isSubscriptionCurrent } from './billing-plan-rules.js';

const NOW = new Date('2026-11-30T12:00:00Z');
const HOUR = 3_600_000;
const active = (msLeft: number): { estado: 'activa'; vigenciaHasta: Date } => ({
  estado: 'activa',
  vigenciaHasta: new Date(NOW.getTime() + msLeft),
});

describe('computeDaysRemaining', () => {
  it.each([
    ['36 h left', 36 * HOUR, 2],
    ['24 h left', 24 * HOUR, 1],
    ['1 ms left', 1, 1],
    ['already past (still activa)', -HOUR, 0],
  ])('activa with %s → %i', (_label, ms, expected) => {
    expect(computeDaysRemaining(active(ms), NOW)).toBe(expected);
  });

  it('vencida and sin_plan → null', () => {
    expect(computeDaysRemaining({ estado: 'vencida', vigenciaHasta: NOW }, NOW)).toBeNull();
    expect(computeDaysRemaining({ estado: 'sin_plan', vigenciaHasta: null }, NOW)).toBeNull();
  });

  it('accepts ISO strings', () => {
    const s = { estado: 'activa' as const, vigenciaHasta: new Date(NOW.getTime() + 36 * HOUR).toISOString() };
    expect(computeDaysRemaining(s, NOW)).toBe(2);
  });
});

describe('isSubscriptionCurrent', () => {
  it('only activa with a future end', () => {
    expect(isSubscriptionCurrent(active(HOUR), NOW)).toBe(true);
    expect(isSubscriptionCurrent(active(-HOUR), NOW)).toBe(false);
    expect(isSubscriptionCurrent(active(0), NOW)).toBe(false);
    expect(isSubscriptionCurrent({ estado: 'vencida', vigenciaHasta: new Date(NOW.getTime() + HOUR) }, NOW)).toBe(
      false,
    );
    expect(isSubscriptionCurrent({ estado: 'activa', vigenciaHasta: null }, NOW)).toBe(false);
  });
});

describe('isLowerTier', () => {
  it('is true only when both tiers exist and the requested is lower', () => {
    expect(isLowerTier(2, 1)).toBe(true);
    expect(isLowerTier(2, 2)).toBe(false);
    expect(isLowerTier(2, 3)).toBe(false);
    expect(isLowerTier(null, 1)).toBe(false);
    expect(isLowerTier(2, null)).toBe(false);
    expect(isLowerTier(undefined, undefined)).toBe(false);
  });
});
