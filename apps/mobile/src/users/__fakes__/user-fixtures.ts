import type { IDeletionRequestListItem } from '@sofiapp/shared/account';
import type { TenantUserDTO } from '@sofiapp/shared/inbox';
import type { ManagedUserDTO, SeatUsageDTO, UserActionsDTO } from '@sofiapp/shared/users';

export const ALL_ACTIONS: UserActionsDTO = { editar: true, contrasena: true, estado: true, eliminar: true };
export const NO_ACTIONS: UserActionsDTO = { editar: false, contrasena: false, estado: false, eliminar: false };

export function managedUser(over: Partial<ManagedUserDTO> & { id: string; nombre: string }): ManagedUserDTO {
  return {
    tenantId: 't1',
    email: `${over.id}@empresa.co`,
    rol: 'admin',
    rolEmpresa: 'asesor',
    coordinadorId: null,
    activo: true,
    esPrincipal: false,
    puedeGestionarAdministradores: false,
    acciones: ALL_ACTIONS,
    ...over,
  };
}

/** The viewer (u1, Ana) plus a principal, a coordinator and two advisors. */
export function company(): ManagedUserDTO[] {
  return [
    managedUser({ id: 'u1', nombre: 'Ana', rolEmpresa: 'administrador', acciones: NO_ACTIONS }),
    managedUser({ id: 'p1', nombre: 'Pablo', rolEmpresa: 'administrador', esPrincipal: true, acciones: NO_ACTIONS }),
    managedUser({ id: 'c1', nombre: 'Carla', rolEmpresa: 'coordinador' }),
    managedUser({ id: 'a1', nombre: 'Andrés', coordinadorId: 'c1' }),
    managedUser({ id: 'a2', nombre: 'Bea', activo: false, acciones: { ...NO_ACTIONS, estado: true } }),
  ];
}

export function tenantUser(user: ManagedUserDTO): TenantUserDTO {
  const { id, nombre, rolEmpresa, activo, esPrincipal, coordinadorId } = user;
  return { id, nombre, ...(rolEmpresa ? { rolEmpresa } : {}), activo, esPrincipal, coordinadorId };
}

export function seats(over: Partial<SeatUsageDTO> = {}): SeatUsageDTO {
  return { usuarios: { usado: 4, limite: 5 }, administradores: { usado: 2, limite: 3 }, ...over };
}

export function deletionRequest(over: Partial<IDeletionRequestListItem> = {}): IDeletionRequestListItem {
  return {
    id: 'r1',
    status: 'pending',
    requestedAt: new Date().toISOString(),
    userId: 'a1',
    userName: 'Andrés',
    userEmail: 'a1@empresa.co',
    companyRole: 'asesor',
    ...over,
  };
}
