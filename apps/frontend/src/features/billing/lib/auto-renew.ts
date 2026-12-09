import type { PeriodoCobro, RenewalIssueCode, ISubscription } from '../types/index.js';

export type AutoRenewBlock = 'no-card' | 'fiscal-incomplete';

export interface AutoRenewAvailability {
  /** Whether the switch is interactive. */
  canToggle: boolean;
  /** Why it cannot be turned on; null when it can (or when it is already on). */
  block: AutoRenewBlock | null;
}

export function getAutoRenewAvailability(input: {
  autoRenew: boolean;
  hasCard: boolean;
  fiscalComplete: boolean;
}): AutoRenewAvailability {
  // Turning off is always allowed.
  if (input.autoRenew) return { canToggle: true, block: null };
  if (!input.hasCard) return { canToggle: false, block: 'no-card' };
  if (!input.fiscalComplete) return { canToggle: false, block: 'fiscal-incomplete' };
  return { canToggle: true, block: null };
}

export const AUTO_RENEW_BLOCK_TEXT: Record<AutoRenewBlock, string> = {
  'no-card': 'Guarda una tarjeta para activar el cobro automático',
  'fiscal-incomplete': 'Completa tus datos de facturación para activar el cobro automático',
};

/**
 * The backend's 409 for an outdated recurring authorization (HU-BILL-04) is the only one that starts
 * with this text, and has no dedicated code: this is the single coupling with the message.
 */
export const RECURRING_VERSION_CHANGED_PREFIX = 'La autorización de cobro recurrente cambió';

export type RenewalNotice =
  | { kind: 'issue'; code: RenewalIssueCode; validUntil: string | null; period: PeriodoCobro | null }
  | { kind: 'failed'; retryAt: string | null; validUntil: string | null }
  | { kind: 'in-progress' }
  | { kind: 'card-expiring' };

/** Order: issue, failed, in-progress, card-expiring. Only for `activa`. Legacy fields are read here only. */
export function getRenewalNotices(sub: ISubscription): RenewalNotice[] {
  if (sub.estado !== 'activa') return [];
  const { renewal } = sub;
  const notices: RenewalNotice[] = [];
  if (sub.autoRenew && renewal.issue) {
    notices.push({ kind: 'issue', code: renewal.issue, validUntil: sub.vigenciaHasta, period: sub.periodo });
  } else if (sub.autoRenew && renewal.lastFailure) {
    notices.push({ kind: 'failed', retryAt: renewal.lastFailure.retryAt, validUntil: sub.vigenciaHasta });
  }
  if (renewal.inProgress) notices.push({ kind: 'in-progress' });
  if (renewal.cardExpiresBeforeNextCharge) notices.push({ kind: 'card-expiring' });
  return notices;
}

export type NextChargeText =
  | { kind: 'scheduled'; at: string; amountCop: string | null }
  | { kind: 'imminent' }
  | null;

export function getNextChargeText(sub: ISubscription, now: Date): NextChargeText {
  const { renewal } = sub;
  if (!sub.autoRenew || !renewal.nextChargeAt) return null;
  if (new Date(renewal.nextChargeAt).getTime() > now.getTime()) {
    return { kind: 'scheduled', at: renewal.nextChargeAt, amountCop: renewal.nextChargeAmountCop };
  }
  return !renewal.inProgress && !renewal.lastFailure && !renewal.issue ? { kind: 'imminent' } : null;
}

export function isSectionVisible(sub: ISubscription | undefined, hasCard: boolean): boolean {
  return sub?.estado === 'activa' || hasCard;
}
