import type { EstadoPago } from '@sofiapp/shared';
import type { RenewalAction, RenewalAttempt } from './billing.types.js';

// HU-BILL-04 (ADR 0026 §6–§9): pure rules of the renewal cycle. No I/O, no clock of their own.

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Final, non-approved states: each one counts as a failed attempt (plan §3). */
export const FAILED_PAYMENT_STATES: readonly EstadoPago[] = ['RECHAZADO', 'ERROR', 'EXPIRADO', 'ANULADO'];

export function isFailedPayment(estado: EstadoPago): boolean {
  return FAILED_PAYMENT_STATES.includes(estado);
}

export interface RenewalCyclePayment {
  renewalAttempt: RenewalAttempt;
  estado: EstadoPago;
  finalizadoEn: Date | null;
}

export interface RenewalCycleInput {
  subscription: { estado: string; renovacionAutomatica: boolean; vigenciaHasta: Date | null };
  /** Renewal payments of this tenant with `renewalFor === vigenciaHasta`. */
  payments: readonly RenewalCyclePayment[];
  now: Date;
  daysBefore: number;
  retryAfterHours: number;
}

export function nextChargeAt(vigenciaHasta: Date, daysBefore: number): Date {
  return new Date(vigenciaHasta.getTime() - daysBefore * DAY_MS);
}

/** When attempt 2 may run, given the moment attempt 1 finished. */
export function retryAt(failedAt: Date, retryAfterHours: number): Date {
  return new Date(failedAt.getTime() + retryAfterHours * HOUR_MS);
}

/** What the cycle needs now. The sweep and the charge job both decide with this function. */
export function decideRenewalAction(i: RenewalCycleInput): RenewalAction {
  const { subscription: sub, now } = i;
  if (
    sub.estado !== 'activa' ||
    !sub.renovacionAutomatica ||
    !sub.vigenciaHasta ||
    sub.vigenciaHasta.getTime() <= now.getTime()
  ) {
    return { kind: 'not_eligible' };
  }
  if (now.getTime() < nextChargeAt(sub.vigenciaHasta, i.daysBefore).getTime()) {
    return { kind: 'not_due' };
  }
  if (i.payments.some((p) => p.estado === 'APROBADO')) return { kind: 'already_paid' };
  if (i.payments.some((p) => p.estado === 'PENDIENTE')) return { kind: 'in_progress' };

  const first = i.payments.find((p) => p.renewalAttempt === 1);
  const second = i.payments.find((p) => p.renewalAttempt === 2);
  if (second) return { kind: 'exhausted' };
  if (!first) return { kind: 'charge', attempt: 1 };
  // `first` is final and not approved here. Without `finalizadoEn` the retry clock starts now.
  const failedAt = first.finalizadoEn ?? now;
  return now.getTime() >= retryAt(failedAt, i.retryAfterHours).getTime()
    ? { kind: 'charge', attempt: 2 }
    : { kind: 'retry_scheduled' };
}

/**
 * A card is valid until the last instant of its expiry month. `true` when that instant is at or
 * before `at`; `false` when Wompi did not give the month or the year.
 */
export function cardExpiresBefore(expMonth: number | null, expYear: number | null, at: Date): boolean {
  if (expMonth === null || expYear === null) return false;
  const validUntilExclusive = Date.UTC(expYear, expMonth, 1);
  return validUntilExclusive <= at.getTime();
}
