import type { UseQueryResult } from '@tanstack/react-query';
import type { Paginated } from '@sofiapp/shared/inbox';
import type { NotificationDTO } from '@sofiapp/shared/notifications';
import { notificationsHooks } from '@/api/notifications-client';

export function useNotifications(page = 1, limit = 20): UseQueryResult<Paginated<NotificationDTO>> {
  return notificationsHooks.useNotifications(page, limit);
}
