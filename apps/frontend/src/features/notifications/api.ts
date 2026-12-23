import type { Paginated } from '@sofiapp/shared/inbox';
import type { NotificationDTO } from '@sofiapp/shared/notifications';
import { notificationsApi } from '@/api/notifications-client';

// MOB-10: same signatures as before, now over `@sofiapp/api-client`.
export function fetchNotifications(page = 1, limit = 20): Promise<Paginated<NotificationDTO>> {
  return notificationsApi.list(page, limit);
}

export function fetchUnreadCount(): Promise<number> {
  return notificationsApi.unreadCount();
}

export function markNotificationRead(id: string): Promise<NotificationDTO> {
  return notificationsApi.markRead(id);
}

export function markAllNotificationsRead(): Promise<void> {
  return notificationsApi.markAllRead();
}
