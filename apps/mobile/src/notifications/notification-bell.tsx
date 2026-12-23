import { useRouter } from 'expo-router';
import { Bell, BellRing } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { organizerHooks, useRemindersOn } from '@/organizer/hooks';
import { useThemeColors } from '@/theme/use-theme-colors';
import { notificationsHooks } from './hooks';

/** «9+» from ten on: the badge keeps its size. */
export function unreadBadgeText(count: number): string {
  return count > 9 ? '9+' : String(count);
}

/** What the bell announces: unread notifications and due reminders, as on the web (MOB-14 D16). */
export function bellLabel(unread: number, reminders: number): string {
  const parts = [
    unread > 0 ? `${unread} sin leer` : null,
    reminders > 0 ? `${reminders} ${reminders === 1 ? 'recordatorio' : 'recordatorios'}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? `Notificaciones, ${parts.join(', ')}` : 'Notificaciones';
}

/**
 * Due reminders for the bell: the same query as the in-app reminder (MOB-13), so it adds no request.
 * Without permission or with reminders off, none.
 */
function useDueReminders(): number {
  const on = useRemindersOn();
  const { data } = organizerHooks.useActive({ enabled: on });
  return on ? (data?.total ?? 0) : 0;
}

/**
 * The bell in the inbox header (MOB-10): unread notifications, live through the socket (D6), plus
 * the due reminders (MOB-14 D16), which ask for attention just the same.
 */
export function NotificationBell(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const { data: unread = 0 } = notificationsHooks.useUnreadCount();
  const reminders = useDueReminders();
  const count = unread + reminders;
  const Icon = count > 0 ? BellRing : Bell;

  return (
    <Button
      variant="ghost"
      className="w-11 px-0"
      testID="notification-bell"
      accessibilityLabel={bellLabel(unread, reminders)}
      onPress={() => router.push('/notifications')}
    >
      <Icon size={22} color={count > 0 ? colors.primary : colors.foreground} />
      {count > 0 ? (
        <View
          pointerEvents="none"
          className="absolute right-0.5 top-1 min-w-[18px] items-center rounded-full bg-primary px-1"
        >
          <Text className="text-[11px] font-semibold text-primary-foreground" style={{ fontVariant: ['tabular-nums'] }}>
            {unreadBadgeText(count)}
          </Text>
        </View>
      ) : null}
    </Button>
  );
}
