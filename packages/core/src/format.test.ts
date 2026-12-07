import { describe, it, expect } from 'vitest';
import { formatInteger, formatPercent, formatShortTime } from './format.js';

// The space before % (and its kind) depends on the ICU build: compare without spaces.
const plain = (s: string): string => s.replace(/\s/g, '');

describe('format', () => {
  it('formats integers with the es-CO thousands separator', () => {
    expect(formatInteger(1234567)).toBe('1.234.567');
  });

  it('formats a fraction as a percent with one decimal', () => {
    expect(plain(formatPercent(0.159))).toBe('15,9%');
  });

  it('formats a short time from ms or ISO', () => {
    const iso = '2026-01-01T15:42:00';
    expect(formatShortTime(iso)).toBe(formatShortTime(new Date(iso).getTime()));
    expect(formatShortTime(iso)).toMatch(/42/);
  });
});
