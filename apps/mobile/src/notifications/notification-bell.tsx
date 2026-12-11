import { useRouter } from 'expo-router';
import { Bell, BellRing } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { notificationsHooks } from './hooks';

/** «9+» from ten on: the badge keeps its size. */
export function unreadBadgeText(count: number): string {
  return count > 9 ? '9+' : String(count);
}

/** The bell in the inbox header (MOB-10): unread count, live through the socket (D6). */
export function NotificationBell(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const { data: unread = 0 } = notificationsHooks.useUnreadCount();
  const Icon = unread > 0 ? BellRing : Bell;

  return (
    <Button
      variant="ghost"
      className="w-11 px-0"
      testID="notification-bell"
      accessibilityLabel={unread > 0 ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'}
      onPress={() => router.push('/notifications')}
    >
      <Icon size={22} color={unread > 0 ? colors.primary : colors.foreground} />
      {unread > 0 ? (
        <View
          pointerEvents="none"
          className="absolute right-0.5 top-1 min-w-[18px] items-center rounded-full bg-primary px-1"
        >
          <Text className="text-[11px] font-semibold text-primary-foreground" style={{ fontVariant: ['tabular-nums'] }}>
            {unreadBadgeText(unread)}
          </Text>
        </View>
      ) : null}
    </Button>
  );
}
