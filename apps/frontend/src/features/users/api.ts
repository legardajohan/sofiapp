import { authApi } from '../../api/auth-client.js';
import { inboxApi, usersApi } from '@/api/inbox-client';
import type { IDeletionRequest, IDeletionRequestListItem } from '@sofiapp/shared/account';
import type {
  CupoUsuarios,
  DeleteUserPayload,
  CreateUserPayload,
  ManageUsersFilters,
  SetUserEstadoPayload,
  UpdateUserPayload,
  UserDTO,
} from './types.js';

/** Administradores activos del propio tenant (alimenta el selector de asignación de HU-OMNI-02). */
export function fetchTenantUsers(): Promise<UserDTO[]> {
  return inboxApi.listTenantUsers<UserDTO>();
}

/** AUTH-06: los desactivados, solo para filtros (no se puede asignar a ellos). */
export function fetchTenantUsersInactivos(): Promise<UserDTO[]> {
  return inboxApi.listTenantUsers<UserDTO>({ active: false });
}

// ── Gestión (AUTH-03/AUTH-04). Administrador, y coordinador sobre su equipo; el backend lo exige.
// MOB-18: every call goes through `@sofiapp/api-client` (`usersApi`), the same as the mobile app.

export function fetchManageUsers(filters: ManageUsersFilters): Promise<UserDTO[]> {
  return usersApi.manage(filters);
}

export function createUser(payload: CreateUserPayload): Promise<UserDTO> {
  return usersApi.create(payload);
}

export function updateUser(id: string, payload: UpdateUserPayload): Promise<UserDTO> {
  return usersApi.update(id, payload);
}

export function setUserEstado(id: string, payload: SetUserEstadoPayload): Promise<UserDTO> {
  return usersApi.setState(id, payload);
}

export function resetUserPassword(id: string, password: string): Promise<void> {
  return usersApi.resetPassword(id, password);
}

// ── AUTH-05 ─────────────────────────────────────────────────────────────────────────────────

export function deleteUser(id: string, payload: DeleteUserPayload): Promise<UserDTO> {
  return usersApi.remove(id, payload);
}

export function fetchCupoUsuarios(): Promise<CupoUsuarios> {
  return usersApi.seatUsage();
}

/** La propia contraseña, siempre con la actual. El backend reemite la cookie de la sesión. */
export function changeOwnPassword(actual: string, nueva: string): Promise<void> {
  // MOB-03: auth and session go through `@sofiapp/api-client`.
  return authApi.changeOwnPassword({ actual, nueva });
}

// ── MOB-05: account deletion requests made from the mobile app (administrators only) ───────────

export function fetchDeletionRequests(): Promise<IDeletionRequestListItem[]> {
  return usersApi.deletionRequests();
}

export function dismissDeletionRequest(id: string): Promise<IDeletionRequest> {
  return usersApi.dismissDeletionRequest(id);
}
