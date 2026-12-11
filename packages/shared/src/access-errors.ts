/**
 * Machine-readable access error codes shared by API, web and mobile.
 *
 * Kept apart from `billing.ts` so the mobile app and the shared client packages can read them
 * without importing billing (ADR 0027 D6).
 *
 * SUBSCRIPTION_REQUIRED: `402 { code: 'SUBSCRIPTION_REQUIRED' }` when the token's tenant is not
 * enabled: no plan, expired plan or suspended tenant (ADR 0025 §2 and §4). The web sends the
 * principal user to Billing; the mobile app shows the single "access unavailable" screen and never
 * the server message (ADR 0027 D7).
 */
export const SUBSCRIPTION_REQUIRED_CODE = 'SUBSCRIPTION_REQUIRED' as const;

export type AccessErrorCode = typeof SUBSCRIPTION_REQUIRED_CODE;

/**
 * SESSION_REVOKED (MOB-05): `401 { code: 'SESSION_REVOKED' }` when the session was revoked on purpose
 * (ADR 0016: deactivated, deleted, password or role change) or the user is no longer active. A plain
 * expired session has no code. The mobile app shows the access-unavailable screen for this code and
 * the login for an expired session (ADR 0027 D7).
 */
export const SESSION_REVOKED_CODE = 'SESSION_REVOKED' as const;

/**
 * Socket.IO handshake rejections (MOB-06 D7). The gateway sets them in `connect_error`'s `data.code`
 * and keeps its Spanish message as is. `TOKEN_INVALID` (expired or invalid access token) tells the
 * mobile app to refresh and reconnect; `SESSION_REVOKED` sends it to the access-unavailable screen.
 */
export const SOCKET_ERROR_CODES = {
  tokenInvalid: 'TOKEN_INVALID',
  sessionRevoked: SESSION_REVOKED_CODE,
  unauthenticated: 'UNAUTHENTICATED',
} as const;

export type SocketErrorCode = (typeof SOCKET_ERROR_CODES)[keyof typeof SOCKET_ERROR_CODES];

/**
 * USAGE_LIMIT (MOB-08): `429 { code: 'USAGE_LIMIT', metric }` when the tenant reached a monthly usage
 * limit. The `message` speaks about the plan, so the mobile app never shows it: it shows a neutral
 * text instead (ADR 0027 D6, store rules M1–M3). The web keeps showing the message.
 */
export const USAGE_LIMIT_CODE = 'USAGE_LIMIT' as const;
