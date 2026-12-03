/**
 * Machine-readable access error codes shared by API, web and mobile.
 *
 * TENANT_SUSPENDED is not emitted yet: HU-SAAS-06 will return it as
 * `403 { code: 'TENANT_SUSPENDED' }`. Clients must already map it to the
 * "access unavailable" screen (ADR 0025, D7 and D14).
 */
export const TENANT_SUSPENDED = 'TENANT_SUSPENDED' as const;

export type AccessErrorCode = typeof TENANT_SUSPENDED;
