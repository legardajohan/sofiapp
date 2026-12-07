import { TENANT_SUSPENDED, type AccessErrorCode } from '@sofiapp/shared/auth';
import { serverMessage } from './errors.js';

/**
 * What a transport tells the app about access (MOB-03, ADR 0025 D7). Transports never navigate:
 * each app turns these into its own screen (web: logout; mobile: the single access message).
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

/** `403 { code: 'TENANT_SUSPENDED' }` (HU-SAAS-06, ADR 0025 D14). */
export function isTenantSuspended(status: number, data: unknown): boolean {
  return (
    status === 403 &&
    typeof data === 'object' &&
    data !== null &&
    (data as Record<string, unknown>)['code'] === TENANT_SUSPENDED
  );
}
