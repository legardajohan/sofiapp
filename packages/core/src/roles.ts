import { COMPANY_ROLES, type CompanyRole, type UserRole } from '@sofiapp/shared/auth';

/**
 * Company roles (AUTH-04, ADR 0017), shared by web and mobile (MOB-03). Twins of the API's
 * `authorize-rol-empresa.middleware.ts`: the UI **hides**, the API **decides**. Never the only
 * defense. Labels are UI text (Spanish).
 */

/** Legacy field names of the API session. */
type RoleUser = { rol: UserRole; rolEmpresa?: CompanyRole } | null;

export const USER_ROLE_LABEL: Readonly<Record<UserRole, string>> = {
  superadmin: 'Superadministrador',
  admin: 'Usuario de empresa',
};

export const COMPANY_ROLE_LABEL: Readonly<Record<CompanyRole, string>> = {
  administrador: 'Administrador',
  coordinador: 'Coordinador',
  asesor: 'Asesor',
};

/** Hierarchy order, for lists and selectors. */
export { COMPANY_ROLES };

/** Role label of a person: "Administrador", "Coordinador"… or "Superadministrador". */
export function roleLabel(user: { rol: UserRole; rolEmpresa?: CompanyRole }): string {
  if (user.rol === 'admin' && user.rolEmpresa) return COMPANY_ROLE_LABEL[user.rolEmpresa];
  return USER_ROLE_LABEL[user.rol];
}

/** "Juan Pérez · Coordinador". Without a known role, just the name. */
export function nameWithRole(name: string, companyRole?: CompanyRole | null): string {
  return companyRole ? `${name} · ${COMPANY_ROLE_LABEL[companyRole]}` : name;
}

export function hasCompanyRole(user: RoleUser, roles: readonly CompanyRole[]): boolean {
  return !!user && user.rol === 'admin' && !!user.rolEmpresa && roles.includes(user.rolEmpresa);
}

// AUTH-05 (ADR 0018): the three roles have the same access; only user management differs. The
// constants stay so access can be restricted again without touching every screen.

/** Sensitive contact data: every role. */
export const SENSITIVE_DATA_ROLES: readonly CompanyRole[] = COMPANY_ROLES;
/** Productivity reports: every role. */
export const REPORTS_ROLES: readonly CompanyRole[] = COMPANY_ROLES;
/** User management: the coordinator only over their team and advisors without a coordinator. */
export const USER_MANAGEMENT_ROLES: readonly CompanyRole[] = ['administrador', 'coordinador'];
/** Company settings and campaigns: every role. */
export const SETTINGS_ROLES: readonly CompanyRole[] = COMPANY_ROLES;

export function canSeeSensitiveData(user: RoleUser): boolean {
  return hasCompanyRole(user, SENSITIVE_DATA_ROLES);
}

export function canSeeReports(user: RoleUser): boolean {
  return hasCompanyRole(user, REPORTS_ROLES);
}

export function canManageUsers(user: RoleUser): boolean {
  return hasCompanyRole(user, USER_MANAGEMENT_ROLES);
}

export function canConfigure(user: RoleUser): boolean {
  return hasCompanyRole(user, SETTINGS_ROLES);
}

export function isAdministrator(user: RoleUser): boolean {
  return hasCompanyRole(user, ['administrador']);
}

export function isCoordinator(user: RoleUser): boolean {
  return hasCompanyRole(user, ['coordinador']);
}

/** Single copy explaining why a piece of data is hidden (tooltip and dialog). */
export const SENSITIVE_DATA_REASON = 'Tu usuario no tiene acceso a este dato.';

// ── Management hierarchy (AUTH-05, ADR 0018). Twin of the API's `user.permisos.ts` ─────────────

type ManagingUser =
  | ({ rol: UserRole; rolEmpresa?: CompanyRole } & {
      esPrincipal?: boolean;
      puedeGestionarAdministradores?: boolean;
    })
  | null;

/** The principal user or an administrator with the permission: the only ones who manage administrators. */
export function managesAdministrators(user: ManagingUser): boolean {
  return (
    isAdministrator(user) && (user?.esPrincipal === true || user?.puedeGestionarAdministradores === true)
  );
}

/** Only the principal user grants or removes the permission to manage administrators. */
export function canGrantAdminPermission(user: ManagingUser): boolean {
  return isAdministrator(user) && user?.esPrincipal === true;
}

/** Roles the user can create or assign, in hierarchy order. */
export function creatableRoles(user: ManagingUser): readonly CompanyRole[] {
  if (isCoordinator(user)) return ['asesor'];
  if (!isAdministrator(user)) return [];
  return managesAdministrators(user) ? COMPANY_ROLES : ['coordinador', 'asesor'];
}
