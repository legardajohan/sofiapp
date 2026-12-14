import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { IDeletionRequest, IDeletionRequestListItem } from '@sofiapp/shared/account';
import type {
  CreateUserBody,
  DeleteUserBody,
  ManagedUserDTO,
  ManageUsersFilters,
  SeatUsageDTO,
  SetUserStateBody,
  UpdateUserBody,
} from '@sofiapp/shared/users';
import { isApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';
import type { UsersApi } from './users.api.js';
import { usersKeys } from './users.keys.js';

/** A 403 means «not for your role»: retrying only delays the message. */
function retryUnlessForbidden(failures: number, error: Error): boolean {
  return !(isApiError(error) && (error.status === 403 || error.status === 404)) && failures < 1;
}

/**
 * After any users write: the list, the quota, the requests and the inbox pickers (all `['users']`).
 * Moving conversations also changes the inbox.
 */
export function onUsersChanged(qc: QueryClient, movedConversations = false): void {
  void qc.invalidateQueries({ queryKey: usersKeys.root });
  if (movedConversations) void qc.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
}

/** The row of `id` in any cached management list, if there is one. */
function cachedUser(qc: QueryClient, id: string): ManagedUserDTO | undefined {
  for (const [, users] of qc.getQueriesData<ManagedUserDTO[]>({ queryKey: [...usersKeys.root, 'manage'] })) {
    const found = users?.find((u) => u.id === id);
    if (found) return found;
  }
  return undefined;
}

export interface UpdateUserVariables {
  id: string;
  body: UpdateUserBody;
}
export interface SetUserStateVariables {
  id: string;
  body: SetUserStateBody;
}
export interface RemoveUserVariables {
  id: string;
  body: DeleteUserBody;
}
export interface ResetPasswordVariables {
  id: string;
  password: string;
}

export interface UsersHooks {
  useManage(filters: ManageUsersFilters, enabled?: boolean): UseQueryResult<ManagedUserDTO[]>;
  /** One person; starts from the row already in a cached list, so the form opens at once. */
  useUser(id: string, enabled?: boolean): UseQueryResult<ManagedUserDTO>;
  useSeatUsage(enabled?: boolean): UseQueryResult<SeatUsageDTO>;
  useDeletionRequests(enabled?: boolean): UseQueryResult<IDeletionRequestListItem[]>;
  useCreate(): UseMutationResult<ManagedUserDTO, Error, CreateUserBody>;
  /** A 409 (coordinator with a team changing role) is left to the caller: it asks where the team goes. */
  useUpdate(): UseMutationResult<ManagedUserDTO, Error, UpdateUserVariables>;
  useSetState(): UseMutationResult<ManagedUserDTO, Error, SetUserStateVariables>;
  useResetPassword(): UseMutationResult<void, Error, ResetPasswordVariables>;
  useRemove(): UseMutationResult<ManagedUserDTO, Error, RemoveUserVariables>;
  useDismissDeletionRequest(): UseMutationResult<IDeletionRequest, Error, string>;
}

export function createUsersHooks(api: UsersApi): UsersHooks {
  return {
    useManage: (filters, enabled = true) =>
      useQuery({
        queryKey: usersKeys.manage(filters),
        queryFn: () => api.manage(filters),
        enabled,
        // Typing in the search must not empty the list between keystrokes.
        placeholderData: keepPreviousData,
        retry: retryUnlessForbidden,
      }),
    useUser: (id, enabled = true) => {
      const qc = useQueryClient();
      return useQuery({
        queryKey: usersKeys.detail(id),
        queryFn: () => api.get(id),
        enabled,
        placeholderData: () => cachedUser(qc, id),
        retry: retryUnlessForbidden,
      });
    },
    useSeatUsage: (enabled = true) =>
      useQuery({ queryKey: usersKeys.seats, queryFn: () => api.seatUsage(), enabled, retry: retryUnlessForbidden }),
    useDeletionRequests: (enabled = true) =>
      useQuery({
        queryKey: usersKeys.deletionRequests,
        queryFn: () => api.deletionRequests(),
        enabled,
        retry: retryUnlessForbidden,
      }),
    useCreate: () => {
      const qc = useQueryClient();
      return useMutation({ mutationFn: (body: CreateUserBody) => api.create(body), onSuccess: () => onUsersChanged(qc) });
    },
    useUpdate: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, body }: UpdateUserVariables) => api.update(id, body),
        onSuccess: () => onUsersChanged(qc),
      });
    },
    useSetState: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, body }: SetUserStateVariables) => api.setState(id, body),
        onSuccess: (_user, { body }) => onUsersChanged(qc, body.conversaciones !== undefined),
      });
    },
    useResetPassword: () =>
      useMutation({ mutationFn: ({ id, password }: ResetPasswordVariables) => api.resetPassword(id, password) }),
    useRemove: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, body }: RemoveUserVariables) => api.remove(id, body),
        onSuccess: (_user, { body }) => onUsersChanged(qc, body.conversaciones !== undefined),
      });
    },
    useDismissDeletionRequest: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: (id: string) => api.dismissDeletionRequest(id),
        onSuccess: () => onUsersChanged(qc),
      });
    },
  };
}
