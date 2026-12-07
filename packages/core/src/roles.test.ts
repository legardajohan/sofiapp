import { describe, it, expect } from 'vitest';
import {
  canGrantAdminPermission,
  canManageUsers,
  canSeeReports,
  creatableRoles,
  managesAdministrators,
  nameWithRole,
  roleLabel,
} from './roles.js';

const admin = { rol: 'admin', rolEmpresa: 'administrador' } as const;
const coordinator = { rol: 'admin', rolEmpresa: 'coordinador' } as const;
const advisor = { rol: 'admin', rolEmpresa: 'asesor' } as const;
const superadmin = { rol: 'superadmin' } as const;

describe('roles (AUTH-04, AUTH-05)', () => {
  it('labels people by role', () => {
    expect(roleLabel(coordinator)).toBe('Coordinador');
    expect(roleLabel(superadmin)).toBe('Superadministrador');
    expect(nameWithRole('Ana', 'asesor')).toBe('Ana · Asesor');
    expect(nameWithRole('Ana', null)).toBe('Ana');
  });

  it('every company role sees reports; only admins and coordinators manage users', () => {
    expect([admin, coordinator, advisor].every(canSeeReports)).toBe(true);
    expect(canSeeReports(superadmin)).toBe(false);
    expect(canManageUsers(admin)).toBe(true);
    expect(canManageUsers(coordinator)).toBe(true);
    expect(canManageUsers(advisor)).toBe(false);
    expect(canManageUsers(null)).toBe(false);
  });

  it('management hierarchy matches the API', () => {
    expect(managesAdministrators(admin)).toBe(false);
    expect(managesAdministrators({ ...admin, puedeGestionarAdministradores: true })).toBe(true);
    expect(canGrantAdminPermission({ ...admin, esPrincipal: true })).toBe(true);
    expect(canGrantAdminPermission({ ...admin, puedeGestionarAdministradores: true })).toBe(false);
    expect(creatableRoles({ ...admin, esPrincipal: true })).toEqual(['administrador', 'coordinador', 'asesor']);
    expect(creatableRoles(admin)).toEqual(['coordinador', 'asesor']);
    expect(creatableRoles(coordinator)).toEqual(['asesor']);
    expect(creatableRoles(advisor)).toEqual([]);
  });
});
