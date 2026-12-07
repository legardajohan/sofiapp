import { describe, it, expect } from 'vitest';
import { formatCurrency, formatNumber } from './currency.js';
import { formatInteger, formatPercent } from './format.js';

describe('currency and format', () => {
  it('never shows a misleading zero', () => {
    expect(formatCurrency(undefined, 'COP')).toBe('Sin calcular');
    expect(formatCurrency(Number.NaN, 'USD')).toBe('Sin calcular');
    expect(formatNumber(null)).toBe('—');
  });

  it('COP has no decimals and USD keeps cents', () => {
    expect(formatCurrency(1500000, 'COP')).toMatch(/1\.500\.000/);
    expect(formatCurrency(12.5, 'USD')).toBe('$12.50');
  });

  it('formats integers and percents in es-CO', () => {
    expect(formatInteger(1234567)).toBe('1.234.567');
    expect(formatPercent(0.159)).toMatch(/15,9\s?%/);
  });
});
