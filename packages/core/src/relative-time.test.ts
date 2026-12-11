import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from './relative-time.js';

const NOW = new Date('2026-12-11T15:00:00.000Z');
const ago = (ms: number): string => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('formatRelativeTime', () => {
  it('says "Ahora" under a minute', () => {
    expect(formatRelativeTime(ago(30_000), NOW)).toBe('Ahora');
  });
  it('counts minutes and hours', () => {
    expect(formatRelativeTime(ago(5 * MIN), NOW)).toBe('Hace 5 min');
    expect(formatRelativeTime(ago(3 * HOUR), NOW)).toBe('Hace 3 h');
  });
  it('says "Ayer" for one day and counts days within a week', () => {
    expect(formatRelativeTime(ago(DAY + HOUR), NOW)).toBe('Ayer');
    expect(formatRelativeTime(ago(4 * DAY), NOW)).toBe('Hace 4 días');
  });
  it('falls back to a short date after a week', () => {
    expect(formatRelativeTime(ago(10 * DAY), NOW)).not.toMatch(/^Hace/);
  });
});
