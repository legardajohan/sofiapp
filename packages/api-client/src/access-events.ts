import { SUBSCRIPTION_REQUIRED_CODE, type AccessErrorCode } from '@sofiapp/shared/auth';
import { serverMessage } from './errors.js';

/**
 * What a transport tells the app about access (MOB-03, ADR 0027 D7). Transports never navigate:
 * each app turns these into its own screen. Web: logout, or revalidate the session and billing
 * (ADR 0025 §6). Mobile: the single access-unavailable message, never the server text.
 */
export type AccessEvent =
  | { type: 'session-ended'; reason: 'expired' | 'revoked' }
  | { type: 'access-unavailable'; code: AccessErrorCode };

export type AccessEventListener = (event: AccessEvent) => void;

/** Message of the API when the session was revoked (ADR 0016). */
const REVOKED_MESSAGE = 'Sesión revocada.';

export function sessionEndedReason(data: unknown): 'expired' | 'revoked' {
  return serverMessage(data) === REVOKED_MESSAGE ? 'revoked' : 'expired';
}

/** `402 { code: 'SUBSCRIPTION_REQUIRED' }`: no plan, expired plan or suspended tenant (ADR 0025 §4). */
export function isSubscriptionRequired(status: number, data: unknown): boolean {
  return (
    status === 402 &&
    typeof data === 'object' &&
    data !== null &&
    (data as Record<string, unknown>)['code'] === SUBSCRIPTION_REQUIRED_CODE
  );
}
