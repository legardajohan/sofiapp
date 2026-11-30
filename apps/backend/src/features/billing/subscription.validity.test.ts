import { describe, it, expect } from 'vitest';
import { addCalendarMonthsUtc, computeValidity } from './subscription.validity.js';

const d = (iso: string): Date => new Date(iso);

describe('HU-BILL-03 — addCalendarMonthsUtc', () => {
  it('clamps to the last day of the target month', () => {
    expect(addCalendarMonthsUtc(d('2027-01-31T10:00:00.000Z'), 1).toISOString()).toBe('2027-02-28T10:00:00.000Z');
    expect(addCalendarMonthsUtc(d('2028-01-31T10:00:00.000Z'), 1).toISOString()).toBe('2028-02-29T10:00:00.000Z');
    expect(addCalendarMonthsUtc(d('2028-02-29T00:00:00.000Z'), 12).toISOString()).toBe('2029-02-28T00:00:00.000Z');
  });

  it('crosses year boundaries and keeps the UTC time', () => {
    expect(addCalendarMonthsUtc(d('2026-11-15T23:59:59.999Z'), 3).toISOString()).toBe('2027-02-15T23:59:59.999Z');
  });
});

describe('HU-BILL-03 — computeValidity', () => {
  const now = d('2026-11-28T12:00:00.000Z');

  it.each([
    ['mensual', '2026-12-28T12:00:00.000Z'],
    ['trimestral', '2027-02-28T12:00:00.000Z'],
    ['semestral', '2027-05-28T12:00:00.000Z'],
    ['anual', '2027-11-28T12:00:00.000Z'],
  ] as const)('no subscription: %s counts from now', (period, until) => {
    const v = computeValidity(null, period, now);
    expect(v.vigenciaDesde).toEqual(now);
    expect(v.vigenciaHasta.toISOString()).toBe(until);
  });

  it('active and in force: extends from vigenciaHasta and keeps vigenciaDesde', () => {
    const v = computeValidity(
      { estado: 'activa', vigenciaDesde: d('2026-10-01T00:00:00.000Z'), vigenciaHasta: d('2026-12-15T00:00:00.000Z') },
      'trimestral',
      now,
    );
    expect(v.vigenciaDesde.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(v.vigenciaHasta.toISOString()).toBe('2027-03-15T00:00:00.000Z');
  });

  it.each([
    [{ estado: 'vencida', vigenciaDesde: d('2026-01-01T00:00:00.000Z'), vigenciaHasta: d('2026-06-01T00:00:00.000Z') }],
    [{ estado: 'activa', vigenciaDesde: d('2026-01-01T00:00:00.000Z'), vigenciaHasta: d('2026-11-28T12:00:00.000Z') }],
    [{ estado: 'sin_plan', vigenciaDesde: null, vigenciaHasta: null }],
  ] as const)('not in force counts from now', (snapshot) => {
    const v = computeValidity({ ...snapshot }, 'mensual', now);
    expect(v.vigenciaDesde).toEqual(now);
    expect(v.vigenciaHasta.toISOString()).toBe('2026-12-28T12:00:00.000Z');
  });
});
