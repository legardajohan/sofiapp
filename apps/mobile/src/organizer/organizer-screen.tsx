import { FlashList } from '@shopify/flash-list';
import type { OrganizerItemDTO, OrganizerState, PendingEventDTO } from '@sofiapp/shared/organizer';
import { useRouter } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { TabScreen } from '@/components/tab-screen';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { FiltersSheet } from './filters-sheet';
import { activeFiltersCount, useOrganizerFilters, type OrganizerView } from './filters.store';
import { EventRow } from './history-timeline';
import { organizerHooks, useCanUseOrganizer } from './hooks';
import { OrganizerSwitch } from './organizer-switch';
import { PendingRow } from './pending-row';
import { StateSegments } from './state-segments';

const EMPTY: Record<OrganizerView, { title: string; description: string }> = {
  pendiente: {
    title: 'No tienes pendientes próximos',
    description: 'Marca una nota como pendiente en la ficha de un contacto y aparecerá aquí.',
  },
  vencido: { title: 'Nada vencido', description: 'Los pendientes que pasen su hora sin gestionarse aparecerán aquí.' },
  pospuesto: { title: 'Nada pospuesto', description: 'Aquí verás los pendientes que se movieron a otra fecha.' },
  cerrado: { title: 'Aún no hay pendientes cerrados', description: 'Al cerrar uno, queda aquí con su motivo.' },
  historial: { title: 'Sin movimientos', description: 'Cada vez que se programa, pospone o cierra un pendiente, queda aquí.' },
};

function FilterButton({ onPress }: { onPress(): void }): ReactElement {
  const colors = useThemeColors();
  const count = useOrganizerFilters((s) => activeFiltersCount(s.filters));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `Filtros, ${count} activos` : 'Filtros'}
      testID="organizer-filters"
      onPress={onPress}
      className="h-11 min-w-11 flex-row items-center justify-center gap-1 rounded-full px-2 active:bg-accent"
    >
      <SlidersHorizontal size={22} color={count > 0 ? colors.primary : colors.foreground} />
      {count > 0 ? (
        <Text className="text-sm font-semibold text-primary" style={{ fontVariant: ['tabular-nums'] }}>
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

function Footer({ loading }: { loading: boolean }): ReactElement | null {
  const colors = useThemeColors();
  return loading ? <ActivityIndicator className="py-4" color={colors.mutedForeground} /> : null;
}

/** The pending tasks of one state, page after page (MOB-13 D4). */
function PendingList({ state }: { state: OrganizerState }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const filters = useOrganizerFilters((s) => s.filters);
  const query = organizerHooks.useListPages(state, filters);
  const items = query.data?.pages.flatMap((p) => p.data) ?? [];
  const open = useCallback((item: OrganizerItemDTO) => router.push(`/organizer/${item.id}`), [router]);

  if (query.isPending) return <SkeletonRows label="Cargando pendientes" />;
  if (query.isError && items.length === 0) {
    return (
      <StateMessage
        title="No se pudieron cargar los pendientes"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  }
  if (items.length === 0) return <StateMessage {...EMPTY[state]} />;
  return (
    <FlashList
      testID="organizer-list"
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <PendingRow item={item} onPress={open} />}
      ItemSeparatorComponent={() => <View className="ml-6 h-px bg-border" />}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      ListFooterComponent={<Footer loading={query.isFetchingNextPage} />}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          onRefresh={() => void query.refetch()}
          tintColor={colors.mutedForeground}
        />
      }
    />
  );
}

/** «Historial»: what happened to every pending task, newest first (the web's activity feed). */
function ActivityList(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const { clienteId, responsableId } = useOrganizerFilters((s) => s.filters);
  const query = organizerHooks.useActivityPages({ clienteId, responsableId }, true);
  const events = query.data?.pages.flatMap((p) => p.data) ?? [];
  const open = useCallback((event: PendingEventDTO) => router.push(`/organizer/${event.notaId}`), [router]);

  if (query.isPending) return <SkeletonRows label="Cargando historial" />;
  if (query.isError && events.length === 0) {
    return (
      <StateMessage
        title="No se pudo cargar el historial"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  }
  if (events.length === 0) return <StateMessage {...EMPTY.historial} />;
  return (
    <FlashList
      testID="organizer-activity"
      data={events}
      keyExtractor={(event) => event.id}
      renderItem={({ item, index }) => (
        <EventRow event={item} showClient onPress={open} last={index === events.length - 1} />
      )}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      ListFooterComponent={<Footer loading={query.isFetchingNextPage} />}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          onRefresh={() => void query.refetch()}
          tintColor={colors.mutedForeground}
        />
      }
    />
  );
}

/**
 * The Organizer tab (MOB-13 D4, D7): the reminders switch, one state at a time with its count, the
 * filters and the activity feed. Without the notes' role it explains why there is nothing.
 */
export function OrganizerScreen(): ReactElement {
  const allowed = useCanUseOrganizer();
  const { view, filters, setView } = useOrganizerFilters();
  const counts = organizerHooks.useCounts(filters, allowed);
  const [filtersOpen, setFiltersOpen] = useState(false);

  if (!allowed) {
    return (
      <TabScreen title="Organizador">
        <StateMessage
          title="El Organizador no está disponible para tu rol"
          description="Los pendientes son notas de los contactos, y tu rol no puede verlas."
        />
      </TabScreen>
    );
  }

  return (
    <TabScreen title="Organizador" actions={<FilterButton onPress={() => setFiltersOpen(true)} />}>
      <OrganizerSwitch />
      <StateSegments value={view} counts={counts.data} onChange={setView} />
      <View className="flex-1">{view === 'historial' ? <ActivityList /> : <PendingList state={view} />}</View>
      <FiltersSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} />
    </TabScreen>
  );
}
