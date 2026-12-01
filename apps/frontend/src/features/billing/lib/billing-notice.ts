import type { ISubscription } from '../types/index.js';

/** The notice shows from this many days before expiry (inclusive). */
export const BILLING_NOTICE_THRESHOLD_DAYS = 7;

export const BILLING_NOTICE_STORAGE_KEY = 'sofiapp.billingNotice.dismissed';

export type BillingNoticeKind = 'no-plan' | 'expired' | 'expiring';

export interface BillingNotice {
  kind: BillingNoticeKind;
  planName: string | null;
  validUntil: string | null;
  daysRemaining: number | null;
}

/** Pure rule: which notice (if any) the subscription deserves. Legacy `estado` values read only here. */
export function getBillingNotice(sub: ISubscription | undefined): BillingNotice | null {
  if (!sub) return null;
  const base = { planName: sub.planName, validUntil: sub.vigenciaHasta, daysRemaining: sub.daysRemaining };
  if (sub.estado === 'sin_plan') return { kind: 'no-plan', ...base };
  if (sub.estado === 'vencida') return { kind: 'expired', ...base };
  if (
    sub.estado === 'activa' &&
    sub.daysRemaining !== null &&
    sub.daysRemaining <= BILLING_NOTICE_THRESHOLD_DAYS
  ) {
    return { kind: 'expiring', ...base };
  }
  return null;
}

/** `/settings/billing` and any subroute (the page already shows the state and the same CTAs). */
export function isBillingRoute(pathname: string): boolean {
  return pathname === '/settings/billing' || pathname.startsWith('/settings/billing/');
}

export function dismissKey(userId: string, kind: BillingNoticeKind): string {
  return `${userId}:${kind}`;
}

export function readDismissed(): string | null {
  try {
    return sessionStorage.getItem(BILLING_NOTICE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeDismissed(value: string): void {
  try {
    sessionStorage.setItem(BILLING_NOTICE_STORAGE_KEY, value);
  } catch {
    // Strict private mode: the dismissal then lives only in component state.
  }
}
