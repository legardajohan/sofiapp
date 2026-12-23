import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type {
  ActiveRemindersDTO,
  CloseReasonsDTO,
  ClosePendingBody,
  CustomCloseReasonDTO,
  OrganizerCountsDTO,
  OrganizerFilters,
  OrganizerItemDTO,
  OrganizerPage,
  OrganizerPreferenceDTO,
  OrganizerState,
  PendingActivityPage,
  PendingEventDTO,
  PostponePendingBody,
} from '@sofiapp/shared/organizer';
import { contactKeys } from './contacts.keys.js';
import { isApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';
import type { OrganizerApi } from './organizer.api.js';
import { organizerKeys } from './organizer.keys.js';

/** The server is the truth of what fell due: asked every minute, the socket only brings it sooner. */
export const ACTIVE_REMINDERS_REFRESH_MS = 60_000;

const PREFERENCE_STALE_MS = 5 * 60 * 1000;

/** A 403 means «this data is not for you» (the notes' role gate): retrying it only delays the UI. */
function retryUnlessForbidden(failures: number, error: Error): boolean {
  return !(isApiError(error) && error.status === 403) && failures < 1;
}

/** 409: another tab, tap or teammate already handled it. Not a failure: refresh and say so. */
export function isAlreadyHandled(error: unknown): boolean {
  return isApiError(error) && error.status === 409;
}

/**
 * Closing, postponing or reopening changes the Organizer, the pipeline column, the contact's notes
 * (the pending badge) and, if tags were added, the inbox.
 */
export function onPendingChanged(queryClient: QueryClient, clientId: string): void {
  void queryClient.invalidateQueries({ queryKey: organizerKeys.root });
  void queryClient.invalidateQueries({ queryKey: organizerKeys.pending });
  void queryClient.invalidateQueries({ queryKey: contactKeys.notes(clientId) });
  void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
}

export interface PendingAction<TBody> {
  id: string;
  clienteId: string;
  body: TBody;
}

export interface OrganizerHooks {
  /** `enabled` = the user may use the Organizer (`canSeeSensitiveData`). */
  usePreference(enabled: boolean): UseQueryResult<OrganizerPreferenceDTO>;
  /** Optimistic: the switch answers at once and goes back if the API refuses. */
  useSetPreference(): UseMutationResult<OrganizerPreferenceDTO, unknown, boolean, { previous?: OrganizerPreferenceDTO }>;
  useActive(options: { enabled: boolean; refetchInterval?: number | false }): UseQueryResult<ActiveRemindersDTO>;
  useList(state: OrganizerState, filters: OrganizerFilters, page: number): UseQueryResult<OrganizerPage>;
  /** Page after page, for an endless list (mobile). */
  useListPages(
    state: OrganizerState,
    filters: OrganizerFilters,
    enabled?: boolean,
  ): UseInfiniteQueryResult<InfiniteData<OrganizerPage, number>>;
  useCounts(filters: OrganizerFilters, enabled?: boolean): UseQueryResult<OrganizerCountsDTO>;
  useDetail(id: string | null): UseQueryResult<OrganizerItemDTO>;
  useHistory(id: string | null): UseQueryResult<PendingEventDTO[]>;
  useActivityPages(
    filters: Pick<OrganizerFilters, 'clienteId' | 'responsableId'>,
    enabled: boolean,
  ): UseInfiniteQueryResult<InfiniteData<PendingActivityPage, number>>;
  useCloseReasons(enabled: boolean): UseQueryResult<CloseReasonsDTO>;
  useCreateCloseReason(): UseMutationResult<CustomCloseReasonDTO, unknown, string>;
  useClose(): UseMutationResult<OrganizerItemDTO, unknown, PendingAction<ClosePendingBody>>;
  usePostpone(): UseMutationResult<OrganizerItemDTO, unknown, PendingAction<PostponePendingBody>>;
  useReopen(): UseMutationResult<void, unknown, { id: string; clienteId: string }>;
}

function nextPage(last: { page: number; limit: number; total: number }): number | undefined {
  return last.page * last.limit < last.total ? last.page + 1 : undefined;
}

/**
 * Organizer hooks over a given API (MOB-13), built once per app. They never show toasts: each app
 * decides how to tell the user. A 409 still refreshes (`onPendingChanged`) before the error reaches
 * the screen, so the stale row disappears.
 */
export function createOrganizerHooks(api: OrganizerApi): OrganizerHooks {
  return {
    usePreference(enabled) {
      return useQuery({
        queryKey: organizerKeys.preference,
        queryFn: () => api.getPreference(),
        enabled,
        staleTime: PREFERENCE_STALE_MS,
        retry: retryUnlessForbidden,
      });
    },
    useSetPreference() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (activo: boolean) => api.setPreference(activo),
        onMutate: async (activo: boolean) => {
          await queryClient.cancelQueries({ queryKey: organizerKeys.preference });
          const previous = queryClient.getQueryData<OrganizerPreferenceDTO>(organizerKeys.preference);
          queryClient.setQueryData<OrganizerPreferenceDTO>(organizerKeys.preference, { activo });
          return { previous };
        },
        onError: (_error, _activo, context) => {
          if (context?.previous) queryClient.setQueryData(organizerKeys.preference, context.previous);
        },
        onSuccess: (data) => {
          queryClient.setQueryData(organizerKeys.preference, data);
          // Turning it back on: the reminders that fell due meanwhile must show at once.
          if (data.activo) void queryClient.invalidateQueries({ queryKey: organizerKeys.active });
        },
      });
    },
    useActive({ enabled, refetchInterval = ACTIVE_REMINDERS_REFRESH_MS }) {
      return useQuery({
        queryKey: organizerKeys.active,
        queryFn: () => api.active(),
        enabled,
        refetchInterval,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: retryUnlessForbidden,
      });
    },
    useList(state, filters, page) {
      return useQuery({
        queryKey: organizerKeys.list(state, filters, page),
        queryFn: () => api.list(state, filters, page),
        placeholderData: keepPreviousData,
        retry: retryUnlessForbidden,
      });
    },
    useListPages(state, filters, enabled = true) {
      return useInfiniteQuery({
        queryKey: [...organizerKeys.root, 'lista', state, filters, 'pages'] as const,
        queryFn: ({ pageParam }) => api.list(state, filters, pageParam),
        initialPageParam: 1,
        getNextPageParam: nextPage,
        enabled,
        retry: retryUnlessForbidden,
      });
    },
    useCounts(filters, enabled = true) {
      return useQuery({
        queryKey: organizerKeys.counts(filters),
        queryFn: () => api.counts(filters),
        enabled,
        placeholderData: keepPreviousData,
        retry: retryUnlessForbidden,
      });
    },
    useDetail(id) {
      return useQuery({
        queryKey: organizerKeys.detail(id ?? ''),
        queryFn: () => api.get(id as string),
        enabled: !!id,
        retry: retryUnlessForbidden,
      });
    },
    useHistory(id) {
      return useQuery({
        queryKey: organizerKeys.history(id),
        queryFn: () => api.history(id as string),
        enabled: !!id,
        retry: retryUnlessForbidden,
      });
    },
    useActivityPages(filters, enabled) {
      return useInfiniteQuery({
        queryKey: [...organizerKeys.root, 'actividad', filters, 'pages'] as const,
        queryFn: ({ pageParam }) => api.activity(filters, pageParam),
        initialPageParam: 1,
        getNextPageParam: nextPage,
        enabled,
        retry: retryUnlessForbidden,
      });
    },
    useCloseReasons(enabled) {
      return useQuery({
        queryKey: organizerKeys.reasons,
        queryFn: () => api.listCloseReasons(),
        enabled,
        staleTime: PREFERENCE_STALE_MS,
      });
    },
    useCreateCloseReason() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (nombre: string) => api.createCloseReason(nombre),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: organizerKeys.reasons }),
      });
    },
    useClose() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ id, body }: PendingAction<ClosePendingBody>) => api.close(id, body),
        onSuccess: (_data, { clienteId }) => onPendingChanged(queryClient, clienteId),
        onError: (error, { clienteId }) => {
          if (isAlreadyHandled(error)) onPendingChanged(queryClient, clienteId);
        },
      });
    },
    usePostpone() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ id, body }: PendingAction<PostponePendingBody>) => api.postpone(id, body),
        onSuccess: (_data, { clienteId }) => onPendingChanged(queryClient, clienteId),
        onError: (error, { clienteId }) => {
          if (isAlreadyHandled(error)) onPendingChanged(queryClient, clienteId);
        },
      });
    },
    useReopen() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ id }: { id: string; clienteId: string }) => api.reopen(id),
        onSuccess: (_data, { clienteId }) => onPendingChanged(queryClient, clienteId),
        onError: (error, { clienteId }) => {
          if (isAlreadyHandled(error)) onPendingChanged(queryClient, clienteId);
        },
      });
    },
  };
}
