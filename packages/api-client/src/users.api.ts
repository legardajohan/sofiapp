import type { IDeletionRequest, IDeletionRequestListItem } from '@sofiapp/shared/account';
import {
  USER_HAS_DEPENDENCIES_CODE,
  type CreateUserBody,
  type DeleteUserBody,
  type ManagedUserDTO,
  type ManageUsersFilters,
  type SeatUsageDTO,
  type SetUserStateBody,
  type UpdateUserBody,
  type UserDependenciesDTO,
} from '@sofiapp/shared/users';
import { isApiError } from './errors.js';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

// MOB-18: users management (AUTH-03..06) and account deletion requests (MOB-05). The tenant and the
// viewer always come from the token (rule 2); what the viewer may do comes in `acciones`.

export interface UsersApi {
  /** `activo` defaults to `'todos'`, as the API does. */
  manage(filters: ManageUsersFilters): Promise<ManagedUserDTO[]>;
  /** One person, with `acciones` (the edit form opened from a link). */
  get(id: string): Promise<ManagedUserDTO>;
  seatUsage(): Promise<SeatUsageDTO>;
  create(body: CreateUserBody): Promise<ManagedUserDTO>;
  update(id: string, body: UpdateUserBody): Promise<ManagedUserDTO>;
  /** Deactivate or reactivate. A pending conversation or team is a 409 (`userDependenciesFromError`). */
  setState(id: string, body: SetUserStateBody): Promise<ManagedUserDTO>;
  resetPassword(id: string, password: string): Promise<void>;
  /** Logical delete; `DELETE` with a body (what to do with what is pending). */
  remove(id: string, body: DeleteUserBody): Promise<ManagedUserDTO>;
  /** Administrators only. */
  deletionRequests(): Promise<IDeletionRequestListItem[]>;
  dismissDeletionRequest(id: string): Promise<IDeletionRequest>;
}

export function createUsersApi(transport: HttpTransport): UsersApi {
  const user = (id: string, suffix = ''): string => `/users/${encodeURIComponent(id)}${suffix}`;
  return {
    manage: (filters) =>
      transport.request<ManagedUserDTO[]>({
        method: 'GET',
        path: `/users/manage${toQueryString({
          activo: filters.activo ?? 'todos',
          rolEmpresa: filters.rolEmpresa,
          coordinadorId: filters.coordinadorId,
          q: filters.q,
        })}`,
      }),
    get: (id) => transport.request<ManagedUserDTO>({ method: 'GET', path: user(id) }),
    seatUsage: () => transport.request<SeatUsageDTO>({ method: 'GET', path: '/users/cupo' }),
    create: (body) => transport.request<ManagedUserDTO>({ method: 'POST', path: '/users', body }),
    update: (id, body) => transport.request<ManagedUserDTO>({ method: 'PATCH', path: user(id), body }),
    setState: (id, body) => transport.request<ManagedUserDTO>({ method: 'PATCH', path: user(id, '/estado'), body }),
    resetPassword: async (id, password) => {
      await transport.request<unknown>({ method: 'POST', path: user(id, '/password'), body: { password } });
    },
    remove: (id, body) => transport.request<ManagedUserDTO>({ method: 'DELETE', path: user(id), body }),
    deletionRequests: () =>
      transport.request<IDeletionRequestListItem[]>({ method: 'GET', path: '/users/deletion-requests' }),
    dismissDeletionRequest: (id) =>
      transport.request<IDeletionRequest>({
        method: 'PATCH',
        path: `/users/deletion-requests/${encodeURIComponent(id)}/dismiss`,
      }),
  };
}

/**
 * The 409 that asks what to do with someone's conversations and team before retiring them or
 * changing their role. It is a question for the user, not a failure. Any other error: `null`.
 */
export function userDependenciesFromError(error: unknown): UserDependenciesDTO | null {
  if (!isApiError(error) || error.status !== 409 || error.code !== USER_HAS_DEPENDENCIES_CODE) return null;
  const data = error.data as Partial<UserDependenciesDTO> | null;
  return {
    asignadas: typeof data?.asignadas === 'number' ? data.asignadas : 0,
    flujos: typeof data?.flujos === 'number' ? data.flujos : 0,
    asesores: typeof data?.asesores === 'number' ? data.asesores : 0,
  };
}
