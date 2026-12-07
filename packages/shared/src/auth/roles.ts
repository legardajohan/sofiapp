/**
 * Roles of SofiApp (AUTH-04, ADR 0017), shared by API, web and mobile (MOB-03).
 *
 * The **values** are legacy (Spanish) API data and do not change; the identifiers are English.
 */
export const USER_ROLES = ['superadmin', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Company role. Hierarchy: administrador > coordinador > asesor. */
export const COMPANY_ROLES = ['administrador', 'coordinador', 'asesor'] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];

/** Mobile platforms accepted by the mobile login and device registration (MOB-01, MOB-02). */
export const MOBILE_PLATFORMS = ['ios', 'android'] as const;
export type MobilePlatform = (typeof MOBILE_PLATFORMS)[number];
