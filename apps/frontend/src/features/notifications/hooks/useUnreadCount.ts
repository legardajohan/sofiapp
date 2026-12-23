import type { UseQueryResult } from '@tanstack/react-query';
import { notificationsHooks } from '@/api/notifications-client';

export function useUnreadCount(): UseQueryResult<number> {
  return notificationsHooks.useUnreadCount();
}
