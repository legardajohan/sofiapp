import { createUsersHooks, type UsersHooks } from '@sofiapp/api-client';
import { canManageUsers, isAdministrator, isCoordinator } from '@sofiapp/core';
import type { ISessionUser } from '@sofiapp/shared/auth';
import type { TenantUserDTO } from '@sofiapp/shared/inbox';
import { inboxHooks } from '@/inbox/hooks';
import { usersApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';

// MOB-18: the same users hooks as the web, over the Bearer transport.
export const usersHooks: UsersHooks = createUsersHooks(usersApi);

/**
 * May this user manage users? The gate of the «Más» entry (`USER_MANAGEMENT_ROLES`). Hide-only:
 * the API decides, and a 403 says the same.
 */
export function useCanManageUsers(): boolean {
  const user = useSessionStore((s) => s.user);
  return canManageUsers(user);
}

/** Who is looking: the session user and the two role flags the screens need. */
export function useViewer(): { user: ISessionUser | null; isAdmin: boolean; isCoordinator: boolean } {
  const user = useSessionStore((s) => s.user);
  return { user, isAdmin: isAdministrator(user), isCoordinator: isCoordinator(user) };
}

/**
 * Active people of the company, for the pickers: who receives conversations (anyone active but the
 * one leaving) and who receives a team (active coordinators but the one leaving). Same `['users']`
 * key as the inbox, so every users write refreshes it.
 */
export function usePeople(excludeId?: string): { people: TenantUserDTO[]; coordinators: TenantUserDTO[] } {
  const { data } = inboxHooks.useTenantUsers();
  const people = (data ?? []).filter((u) => u.activo && u.id !== excludeId);
  return { people, coordinators: people.filter((u) => u.rolEmpresa === 'coordinador') };
}
