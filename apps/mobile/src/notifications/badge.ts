import * as Notifications from 'expo-notifications';
import { inboxApi } from '@/lib/api';

// MOB-08 D6: the icon badge counts the conversations assigned to the user with unread messages.

/** Asks the API and sets the badge. Best effort: a failure keeps the last number. */
export async function syncBadge(): Promise<void> {
  try {
    const { assignedUnread } = await inboxApi.unreadCount();
    await Notifications.setBadgeCountAsync(assignedUnread);
  } catch {
    // Offline or no permission: the next sync fixes it.
  }
}

/** Live inbox events come in bursts: one count for the burst, not one per event. */
export const BADGE_SYNC_DEBOUNCE_MS = 1500;
let pendingSync: ReturnType<typeof setTimeout> | null = null;

export function scheduleBadgeSync(): void {
  if (pendingSync) clearTimeout(pendingSync);
  pendingSync = setTimeout(() => {
    pendingSync = null;
    void syncBadge();
  }, BADGE_SYNC_DEBOUNCE_MS);
}

/** On sign-out: no badge and no notification of the previous user stays on the phone. */
export async function clearNotifications(): Promise<void> {
  if (pendingSync) clearTimeout(pendingSync);
  pendingSync = null;
  try {
    await Notifications.setBadgeCountAsync(0);
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // Nothing to clean, or the module is not available.
  }
}
