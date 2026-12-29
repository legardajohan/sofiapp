import { FlashList } from '@shopify/flash-list';
import { loadedNotifications } from '@sofiapp/api-client';
import { formatRelativeTime } from '@sofiapp/core';
import type { NotificationDTO, NotificationType } from '@sofiapp/shared/notifications';
import type { OrganizerItemDTO } from '@sofiapp/shared/organizer';
import { Stack, useRouter } from 'expo-router';
import { Bell, PlugZap, Sparkles, UserCheck, UserX, type LucideIcon } from 'lucide-react-native';
import { useCallback, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { organizerHooks, useRemindersOn } from '@/organizer/hooks';
import { PendingRow } from '@/organizer/pending-row';
import { useSessionStore } from '@/session/session.store';
import { useThemeColors } from '@/theme/use-theme-colors';
import { notificationsHooks } from './hooks';
import { notificationTarget } from './open-notification';

const TYPE_ICON: Record<NotificationType, LucideIcon> = {
  handoff: Sparkles,
  assignment: UserCheck,
  account_deletion_request: UserX,
  channel_connection: PlugZap,
};

function NotificationRow({ notification, onPress }: { notification: NotificationDTO; onPress(n: NotificationDTO): void }): ReactElement {
  const colors = useThemeColors();
  const unread = notification.leidaAt === null;
  const Icon = TYPE_ICON[notification.tipo] ?? Bell; // a type newer than this build must not break the list
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Sin leer. ' : ''}${notification.mensaje}. ${notification.clienteResumen}`}
      testID={`notification-${notification.id}`}
      onPress={() => onPress(notification)}
      className="min-h-[72px] flex-row items-start gap-3 px-6 py-3 active:bg-accent"
    >
      <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-full bg-muted">
        <Icon size={18} color={unread ? colors.primary : colors.mutedForeground} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className={cn('text-base', unread ? 'font-semibold' : 'text-muted-foreground')}>{notification.mensaje}</Text>
        {notification.clienteResumen ? (
          <Text className="text-sm text-muted-foreground" numberOfLines={1}>
            {notification.clienteResumen}
          </Text>
        ) : null}
        <Text className="text-xs text-muted-foreground">{formatRelativeTime(notification.createdAt)}</Text>
      </View>
      {unread ? <View accessibilityElementsHidden className="mt-2 h-2.5 w-2.5 rounded-full bg-primary" /> : null}
    </Pressable>
  );
}

/** Due reminders, the bell's other half (MOB-14 D16). Same query as the in-app reminder. */
function useDueReminderItems(): OrganizerItemDTO[] {
  const on = useRemindersOn();
  const { data } = organizerHooks.useActive({ enabled: on });
  return on ? (data?.items ?? []) : [];
}

function SectionLabel({ children }: { children: string }): ReactElement {
  return (
    <Text accessibilityRole="header" className="px-6 pb-1 pt-4 text-sm font-semibold text-muted-foreground">
      {children}
    </Text>
  );
}

/** The reminders that are due, above the notifications; each one opens its pending task. */
function DueReminders({ items, onOpen }: { items: OrganizerItemDTO[]; onOpen(item: OrganizerItemDTO): void }): ReactElement {
  return (
    <View testID="due-reminders">
      <SectionLabel>Recordatorios</SectionLabel>
      {items.map((item, index) => (
        <View key={item.id}>
          {index > 0 ? <View className="ml-6 h-px bg-border" /> : null}
          <PendingRow item={item} onPress={onOpen} />
        </View>
      ))}
      <View className="mt-2 h-px bg-border" />
      <SectionLabel>Notificaciones</SectionLabel>
    </View>
  );
}

function MarkAllButton(): ReactElement {
  const { data: unread = 0 } = notificationsHooks.useUnreadCount();
  const markAll = notificationsHooks.useMarkAllNotificationsRead();
  return (
    <Button
      variant="ghost"
      className="px-2"
      disabled={unread === 0 || markAll.isPending}
      testID="mark-all-read"
      accessibilityLabel="Marcar todas como leídas"
      onPress={() => markAll.mutate()}
    >
      <Text className={unread === 0 ? 'text-muted-foreground' : 'text-primary'}>Marcar todas</Text>
    </Button>
  );
}

/** The bell's list (MOB-10 criteria 5–7): four states, more pages on scroll. */
export function NotificationsScreen(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const user = useSessionStore((s) => s.user);
  const query = notificationsHooks.useInfiniteNotifications();
  const markRead = notificationsHooks.useMarkNotificationRead();
  const notifications = loadedNotifications(query.data);
  const reminders = useDueReminderItems();
  const openReminder = useCallback((item: OrganizerItemDTO) => router.push(`/organizer/${item.id}`), [router]);

  const open = useCallback(
    (n: NotificationDTO) => {
      if (n.leidaAt === null) markRead.mutate(n.id);
      const target = notificationTarget(n, user);
      if (target) router.push(target);
    },
    [markRead, router, user],
  );

  const loadMore = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  }, [query]);

  let body: ReactElement;
  if (query.isPending) {
    body = <SkeletonRows label="Cargando notificaciones" />;
  } else if (query.isError && notifications.length === 0 && reminders.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar las notificaciones"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else if (notifications.length === 0 && reminders.length === 0) {
    body = (
      <StateMessage
        title="No tienes notificaciones"
        description="Aquí verás las conversaciones que te asignan o te traspasa Sofi."
      />
    );
  } else {
    body = (
      <FlashList
        testID="notifications-list"
        data={notifications}
        keyExtractor={(n) => n.id}
        renderItem={({ item }) => <NotificationRow notification={item} onPress={open} />}
        ItemSeparatorComponent={() => <View className="ml-[72px] h-px bg-border" />}
        ListHeaderComponent={reminders.length > 0 ? <DueReminders items={reminders} onOpen={openReminder} /> : null}
        ListEmptyComponent={
          <Text className="px-6 py-3 text-sm text-muted-foreground">
            {query.isError ? 'No se pudieron cargar las notificaciones.' : 'No tienes notificaciones.'}
          </Text>
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListFooterComponent={
          query.isFetchingNextPage ? <ActivityIndicator className="py-4" color={colors.mutedForeground} /> : null
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ headerRight: () => <MarkAllButton /> }} />
      {body}
    </View>
  );
}
