import { loadedConversations } from '@sofiapp/api-client';
import { FlashList } from '@shopify/flash-list';
import { Link, useRouter } from 'expo-router';
import { ChevronDown, Settings, SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useSessionStore } from '@/session/session.store';
import { useThemeColors } from '@/theme/use-theme-colors';
import { ConversationRow } from './conversation-row';
import { inboxHooks } from './hooks';
import { InboxFiltersSheet } from './inbox-filters';
import { useInboxFilters, VIEW_LABEL } from './inbox-filters.store';
import { mobileErrorMessage } from '@/lib/errors';

/** The inbox (MOB-06): what the backend shows this user (D1), live, newest activity first. */
export function InboxScreen(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const user = useSessionStore((s) => s.user);
  const control = useInboxFilters(user);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const query = inboxHooks.useConversations(control.filters);
  const conversations = useMemo(() => loadedConversations(query.data), [query.data]);

  const open = useCallback((id: string) => router.push(`/conversations/${id}`), [router]);
  const loadMore = (): void => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  };

  let body: ReactElement;
  if (query.isPending) {
    body = <SkeletonRows label="Cargando conversaciones" />;
  } else if (query.isError && conversations.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar las conversaciones"
        description={mobileErrorMessage(query.error, 'Revisa tu conexión e inténtalo de nuevo.')}
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else {
    body = (
      <FlashList
        data={conversations}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <ConversationRow conversation={item} onPress={open} />}
        ItemSeparatorComponent={() => <View className="ml-[80px] h-px bg-border" />}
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
          query.isFetchingNextPage ? (
            <ActivityIndicator className="py-6" color={colors.mutedForeground} accessibilityLabel="Cargando más" />
          ) : null
        }
        ListEmptyComponent={
          control.activeCount > 0 ? (
            <StateMessage
              title="Nada con estos filtros"
              description="Prueba con otra vista o quita los filtros."
              action={{ label: 'Limpiar filtros', onPress: control.clear }}
            />
          ) : (
            <StateMessage
              title="Aún no hay conversaciones"
              description="Cuando un cliente escriba por WhatsApp, aparecerá aquí."
            />
          )
        }
      />
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="min-h-14 flex-row items-center justify-between pl-6 pr-2">
        <Text accessibilityRole="header" className="text-2xl font-semibold">
          Bandeja
        </Text>
        <Link href="/settings" asChild>
          <Button variant="ghost" className="w-11 px-0" accessibilityLabel="Abrir ajustes">
            <Settings size={22} color={colors.foreground} />
          </Button>
        </Link>
      </View>

      <View className="flex-row px-6 pb-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Filtros: ${VIEW_LABEL[control.filters.filtro]}${
            control.activeCount > 0 ? `, ${control.activeCount} activos` : ''
          }`}
          onPress={() => setFiltersOpen(true)}
          testID="inbox-filters"
          className="min-h-11 flex-row items-center gap-2 rounded-full border border-border bg-card px-4 active:bg-accent"
        >
          <SlidersHorizontal size={16} color={colors.mutedForeground} />
          <Text className="text-sm font-medium">{VIEW_LABEL[control.filters.filtro]}</Text>
          {control.activeCount > 0 ? (
            <View className="h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5">
              <Text className="text-xs font-semibold text-primary-foreground">{control.activeCount}</Text>
            </View>
          ) : null}
          <ChevronDown size={16} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <OfflineBanner />
      <View className="flex-1 border-t border-border">{body}</View>

      <InboxFiltersSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} control={control} />
    </SafeAreaView>
  );
}
