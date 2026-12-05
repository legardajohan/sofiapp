import { describe, expect, it } from 'vitest';
import type { EstadoPago } from '@sofiapp/shared';
import {
  cardExpiresBefore,
  decideRenewalAction,
  nextChargeAt,
  type RenewalCycleInput,
  type RenewalCyclePayment,
} from './renewal.rules.js';

const NOW = new Date('2026-12-10T12:00:00Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function input(
  overrides: Partial<RenewalCycleInput['subscription']> = {},
  payments: RenewalCyclePayment[] = [],
  now: Date = NOW,
): RenewalCycleInput {
  return {
    subscription: {
      estado: 'activa',
      renovacionAutomatica: true,
      vigenciaHasta: new Date(NOW.getTime() + 2 * DAY),
      ...overrides,
    },
    payments,
    now,
    daysBefore: 3,
    retryAfterHours: 24,
  };
}

const failed = (estado: EstadoPago, attempt: 1 | 2, finishedAgoH: number): RenewalCyclePayment => ({
  renewalAttempt: attempt,
  estado,
  finalizadoEn: new Date(NOW.getTime() - finishedAgoH * HOUR),
});

describe('HU-BILL-04 — decideRenewalAction', () => {
  it('outside the window → not_due', () => {
    expect(decideRenewalAction(input({ vigenciaHasta: new Date(NOW.getTime() + 4 * DAY) }))).toEqual({
      kind: 'not_due',
    });
  });

  it.each([
    ['switch off', { renovacionAutomatica: false }],
    ['vencida', { estado: 'vencida' }],
    ['sin_plan', { estado: 'sin_plan' }],
    ['validity already passed', { vigenciaHasta: new Date(NOW.getTime() - HOUR) }],
    ['no validity', { vigenciaHasta: null }],
  ])('%s → not_eligible', (_label, overrides) => {
    expect(decideRenewalAction(input(overrides))).toEqual({ kind: 'not_eligible' });
  });

  it('no attempts → charge 1', () => {
    expect(decideRenewalAction(input())).toEqual({ kind: 'charge', attempt: 1 });
  });

  it('a PENDIENTE attempt → in_progress; an APROBADO one → already_paid', () => {
    expect(
      decideRenewalAction(input({}, [{ renewalAttempt: 1, estado: 'PENDIENTE', finalizadoEn: null }])),
    ).toEqual({ kind: 'in_progress' });
    expect(decideRenewalAction(input({}, [failed('APROBADO', 1, 1)]))).toEqual({
      kind: 'already_paid',
    });
  });

  it.each(['RECHAZADO', 'ERROR', 'EXPIRADO', 'ANULADO'] as const)(
    'attempt 1 %s: before 24 h → retry_scheduled; after → charge 2',
    (estado) => {
      expect(decideRenewalAction(input({}, [failed(estado, 1, 23)]))).toEqual({
        kind: 'retry_scheduled',
      });
      expect(decideRenewalAction(input({}, [failed(estado, 1, 24)]))).toEqual({
        kind: 'charge',
        attempt: 2,
      });
    },
  );

  it('attempt 2 failed → exhausted (never a third)', () => {
    expect(
      decideRenewalAction(input({}, [failed('RECHAZADO', 1, 30), failed('RECHAZADO', 2, 1)])),
    ).toEqual({ kind: 'exhausted' });
  });

  it('attempt 2 pending → in_progress', () => {
    expect(
      decideRenewalAction(
        input({}, [
          failed('RECHAZADO', 1, 30),
          { renewalAttempt: 2, estado: 'PENDIENTE', finalizadoEn: null },
        ]),
      ),
    ).toEqual({ kind: 'in_progress' });
  });
});

describe('HU-BILL-04 — nextChargeAt and cardExpiresBefore', () => {
  it('nextChargeAt = vigenciaHasta − days', () => {
    expect(nextChargeAt(new Date('2026-12-20T00:00:00Z'), 3).toISOString()).toBe(
      '2026-12-17T00:00:00.000Z',
    );
  });

  it('a card is valid through the last instant of its month', () => {
    const at = new Date('2026-12-17T00:00:00Z');
    expect(cardExpiresBefore(12, 2026, at)).toBe(false); // same month: still valid
    expect(cardExpiresBefore(11, 2026, at)).toBe(true); // previous month: expired
    expect(cardExpiresBefore(12, 2026, new Date('2027-01-01T00:00:00Z'))).toBe(true);
    expect(cardExpiresBefore(null, 2026, at)).toBe(false);
    expect(cardExpiresBefore(12, null, at)).toBe(false);
  });
});
