import {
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
import type { Paginated } from '@sofiapp/shared/inbox';
import type { NotificationDTO } from '@sofiapp/shared/notifications';
import { NOTIFICATIONS_PAGE_SIZE, type NotificationsApi } from './notifications.api.js';
import { notificationsKeys } from './notifications.keys.js';

export type NotificationsData = InfiniteData<Paginated<NotificationDTO>>;

export interface NotificationsHooks {
  /** Web: one page of the bell's popover. */
  useNotifications(page?: number, limit?: number): UseQueryResult<Paginated<NotificationDTO>>;
  /** Mobile: the full list, paged while `page * limit < total`. */
  useInfiniteNotifications(limit?: number): UseInfiniteQueryResult<NotificationsData>;
  useUnreadCount(): UseQueryResult<number>;
  useMarkNotificationRead(): UseMutationResult<NotificationDTO, unknown, string>;
  useMarkAllNotificationsRead(): UseMutationResult<void, unknown, void>;
}

/** Refreshes the list and the count: after marking, and on `conversation:assigned` / `notification:new`. */
export function invalidateNotifications(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: notificationsKeys.listRoot });
  void queryClient.invalidateQueries({ queryKey: notificationsKeys.unreadCount });
}

/** Every loaded notification, newest first. */
export function loadedNotifications(data: NotificationsData | undefined): NotificationDTO[] {
  return data?.pages.flatMap((page) => page.data) ?? [];
}

export function createNotificationsHooks(api: NotificationsApi): NotificationsHooks {
  return {
    useNotifications(page = 1, limit = NOTIFICATIONS_PAGE_SIZE) {
      return useQuery({ queryKey: notificationsKeys.list(page, limit), queryFn: () => api.list(page, limit) });
    },
    useInfiniteNotifications(limit = NOTIFICATIONS_PAGE_SIZE) {
      return useInfiniteQuery({
        queryKey: notificationsKeys.infinite(limit),
        queryFn: ({ pageParam }) => api.list(pageParam, limit),
        initialPageParam: 1,
        getNextPageParam: (last: Paginated<NotificationDTO>) =>
          last.page * last.limit < last.total ? last.page + 1 : undefined,
      });
    },
    useUnreadCount() {
      return useQuery({ queryKey: notificationsKeys.unreadCount, queryFn: () => api.unreadCount() });
    },
    useMarkNotificationRead() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (id: string) => api.markRead(id),
        onSuccess: () => invalidateNotifications(queryClient),
      });
    },
    useMarkAllNotificationsRead() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: () => api.markAllRead(),
        onSuccess: () => invalidateNotifications(queryClient),
      });
    },
  };
}
