import type { Paginated } from '@sofiapp/shared/inbox';
import type { NotificationDTO, UnreadNotificationsDTO } from '@sofiapp/shared/notifications';
import type { HttpTransport } from './transport.js';

/** Page size of the bell, the API's default. */
export const NOTIFICATIONS_PAGE_SIZE = 20;

export interface NotificationsApi {
  /** The caller's notifications, newest first. */
  list(page?: number, limit?: number): Promise<Paginated<NotificationDTO>>;
  /** Unread notifications of the caller. */
  unreadCount(): Promise<number>;
  markRead(id: string): Promise<NotificationDTO>;
  markAllRead(): Promise<void>;
}

/** The bell (HU-NOTIF-01, MOB-10). Recipient and tenant always come from the token (rule 2). */
export function createNotificationsApi(transport: HttpTransport): NotificationsApi {
  return {
    list: (page = 1, limit = NOTIFICATIONS_PAGE_SIZE) =>
      transport.request<Paginated<NotificationDTO>>({
        method: 'GET',
        path: `/notifications?page=${page}&limit=${limit}`,
      }),
    unreadCount: async () => {
      const { count } = await transport.request<UnreadNotificationsDTO>({
        method: 'GET',
        path: '/notifications/unread-count',
      });
      return count;
    },
    markRead: (id) =>
      transport.request<NotificationDTO>({ method: 'PATCH', path: `/notifications/${encodeURIComponent(id)}/read` }),
    markAllRead: async () => {
      await transport.request<unknown>({ method: 'PATCH', path: '/notifications/read-all' });
    },
  };
}
