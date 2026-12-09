import { describe, it, expect } from 'vitest';
import {
  formatAgeHours,
  formatBogotaDate,
  formatDaysFrom,
  formatMonthLabel,
  tenantDeepLink,
} from './revenue-format.js';

describe('revenue-format', () => {
  it('formats ages in hours and days', () => {
    expect(formatAgeHours(0)).toBe('hace menos de 1 h');
    expect(formatAgeHours(5)).toBe('hace 5 h');
    expect(formatAgeHours(24)).toBe('hace 1 día');
    expect(formatAgeHours(80)).toBe('hace 3 días');
  });

  it('formats day distance by Bogota calendar day', () => {
    const now = new Date('2026-12-05T15:00:00Z');
    expect(formatDaysFrom('2026-12-05T23:00:00Z', now)).toBe('hoy');
    expect(formatDaysFrom('2026-12-09T05:00:00Z', now)).toBe('en 4 días');
    expect(formatDaysFrom('2026-12-06T10:00:00Z', now)).toBe('en 1 día');
    expect(formatDaysFrom('2026-12-03T10:00:00Z', now)).toBe('hace 2 días');
  });

  it('renders dates in Bogota time', () => {
    // 04:00Z is still the previous day in Bogota.
    expect(formatBogotaDate('2026-12-01T04:00:00Z')).toContain('30');
  });

  it('formats the month label', () => {
    expect(formatMonthLabel('2026-12')).toBe('Diciembre de 2026');
  });

  it('builds the tenant deep link', () => {
    expect(tenantDeepLink('acme corp', 'abc')).toBe('/admin/tenants?search=acme%20corp&open=abc');
  });
});
