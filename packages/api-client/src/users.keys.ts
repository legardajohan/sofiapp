import type { ManageUsersFilters } from '@sofiapp/shared/users';

/**
 * Query keys of users management (MOB-18), the ones the web already used. Everything lives under
 * `['users']`, like `inboxKeys.users`: invalidating the root refreshes the management list, the
 * quota, the deletion requests and the people pickers of the inbox at once.
 */
export const usersKeys = {
  root: ['users'] as const,
  manage: (filters: ManageUsersFilters) => ['users', 'manage', filters] as const,
  detail: (id: string) => ['users', 'detail', id] as const,
  seats: ['users', 'cupo'] as const,
  deletionRequests: ['users', 'deletion-requests'] as const,
};
