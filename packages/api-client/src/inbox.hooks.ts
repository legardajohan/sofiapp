import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type {
  ConversationDTO,
  InboxFilters,
  MessageDTO,
  Paginated,
  TagDTO,
  TenantUserDTO,
} from '@sofiapp/shared/inbox';
import type { InboxApi } from './inbox.api.js';
import { inboxKeys } from './inbox.keys.js';
import type { ThreadData } from './inbox.realtime.js';

/** Users and tags change rarely: same long cache as the web's selectors. */
const DIRECTORY_STALE_MS = 5 * 60 * 1000;

export type ConversationsData = InfiniteData<Paginated<ConversationDTO>>;

/** The inbox list, paged by page number while `page * limit < total` (MOB-06). */
export function conversationsQueryOptions(api: InboxApi, filters: InboxFilters) {
  return infiniteQueryOptions({
    queryKey: inboxKeys.conversations(filters),
    queryFn: ({ pageParam }) => api.listConversations(filters, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last: Paginated<ConversationDTO>) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
  });
}

/**
 * The thread, paged **backwards** with the `before` cursor (MOB-06 D2). `pages[0]` is the newest
 * page; each next page holds older messages. It stops when a page comes back short.
 */
export function messagesQueryOptions(api: InboxApi, conversationId: string) {
  return infiniteQueryOptions({
    queryKey: inboxKeys.thread(conversationId),
    queryFn: ({ pageParam }) =>
      api.listMessages(conversationId, pageParam ? { before: pageParam } : {}),
    initialPageParam: null as string | null,
    getNextPageParam: (last: Paginated<MessageDTO>) =>
      last.data.length >= last.limit ? (last.data[0]?.id ?? undefined) : undefined,
  });
}

/** Every loaded message, oldest to newest. */
export function threadMessages(data: ThreadData | undefined): MessageDTO[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.data);
}

/** All conversations loaded so far, in the order the backend sent them. */
export function loadedConversations(data: ConversationsData | undefined): ConversationDTO[] {
  return data ? data.pages.flatMap((page) => page.data) : [];
}

export interface TenantUsersResult {
  data: TenantUserDTO[] | undefined;
  isLoading: boolean;
}

export interface InboxHooks {
  useConversations(filters: InboxFilters): UseInfiniteQueryResult<ConversationsData>;
  useMessages(conversationId: string | null): UseInfiniteQueryResult<ThreadData>;
  useMarkConversationRead(): UseMutationResult<ConversationDTO, unknown, string>;
  useTags(): UseQueryResult<TagDTO[]>;
  /** Active users; with `includeInactive`, also the deactivated ones (filters only, AUTH-06). */
  useTenantUsers(options?: { includeInactive?: boolean }): TenantUsersResult;
}

/**
 * The inbox hooks over a given API (MOB-06 D3). Each app builds them once with its own transport:
 * the web over the cookie, the mobile app over the Bearer token.
 */
export function createInboxHooks(api: InboxApi): InboxHooks {
  return {
    useConversations(filters) {
      return useInfiniteQuery(conversationsQueryOptions(api, filters));
    },
    useMessages(conversationId) {
      return useInfiniteQuery({
        ...messagesQueryOptions(api, conversationId ?? ''),
        enabled: conversationId !== null,
      });
    },
    useMarkConversationRead() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (conversationId: string) => api.markConversationRead(conversationId),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot }),
      });
    },
    useTags() {
      return useQuery({ queryKey: inboxKeys.tags, queryFn: () => api.listTags(), staleTime: DIRECTORY_STALE_MS });
    },
    useTenantUsers(options = {}) {
      const active = useQuery({
        queryKey: inboxKeys.users,
        queryFn: () => api.listTenantUsers(),
        staleTime: DIRECTORY_STALE_MS,
      });
      const inactive = useQuery({
        queryKey: inboxKeys.inactiveUsers,
        queryFn: () => api.listTenantUsers({ active: false }),
        staleTime: DIRECTORY_STALE_MS,
        enabled: options.includeInactive === true,
      });
      const data = active.data
        ? options.includeInactive
          ? [...active.data, ...(inactive.data ?? [])]
          : active.data
        : undefined;
      return { data, isLoading: active.isLoading };
    },
  };
}
