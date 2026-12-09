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
