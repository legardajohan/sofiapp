import { describe, it, expect } from 'vitest';
import { formatPrecioCop, monthlyEquivalentCop, periodosConPrecio } from './pricing.js';

describe('monthlyEquivalentCop', () => {
  it('matches the backend vectors', () => {
    expect(monthlyEquivalentCop('321300', 'trimestral')).toBe('107100.00');
    expect(monthlyEquivalentCop('1142400', 'anual')).toBe('95200.00');
  });

  it('rounds half up to 2 decimals', () => {
    expect(monthlyEquivalentCop('100000', 'trimestral')).toBe('33333.33');
    expect(monthlyEquivalentCop('200000', 'trimestral')).toBe('66666.67');
  });

  it('returns the total itself for monthly', () => {
    expect(monthlyEquivalentCop('119000.5', 'mensual')).toBe('119000.50');
  });

  it('returns null for an invalid decimal', () => {
    expect(monthlyEquivalentCop('abc', 'anual')).toBeNull();
  });
});

describe('helpers de precios', () => {
  it('periodosConPrecio respeta el orden de presentación', () => {
    expect(periodosConPrecio({ mensual: null, trimestral: '1', semestral: null, anual: '2' })).toEqual([
      'trimestral',
      'anual',
    ]);
  });

  it('formatPrecioCop: "—" si no se ofrece', () => {
    expect(formatPrecioCop(null)).toBe('—');
    expect(formatPrecioCop('119000')).toContain('119.000');
  });
});
