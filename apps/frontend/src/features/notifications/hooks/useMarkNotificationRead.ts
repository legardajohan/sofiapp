import type { UseMutationResult } from '@tanstack/react-query';
import type { NotificationDTO } from '@sofiapp/shared/notifications';
import { notificationsHooks } from '@/api/notifications-client';

export function useMarkNotificationRead(): UseMutationResult<NotificationDTO, unknown, string> {
  return notificationsHooks.useMarkNotificationRead();
}

export function useMarkAllNotificationsRead(): UseMutationResult<void, unknown, void> {
  return notificationsHooks.useMarkAllNotificationsRead();
}
