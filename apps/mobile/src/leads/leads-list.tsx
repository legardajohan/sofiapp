import { FlashList } from '@shopify/flash-list';
import { isApiError } from '@sofiapp/api-client';
import { countActiveFilters } from '@sofiapp/core';
import type { LeadListItemDTO } from '@sofiapp/shared/leads';
import { useRouter } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Text } from '@/components/ui/text';
import { actionsHooks } from '@/inbox/hooks';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { LeadFiltersSheet } from './filters-sheet';
import { leadsHooks, useLeadFiltersStore } from './hooks';
import { LeadRow } from './lead-row';
import { SearchField } from './search-field';

export const NO_LEADS_ACCESS = {
  title: 'Los leads no están disponibles para tu rol',
  description: 'Pídele al administrador de tu empresa que te dé acceso.',
} as const;

/**
 * The lead list (MOB-14 D7): search by name or phone, the web's filters in a sheet and an endless
 * list. Offline it keeps showing what was last loaded (D12).
 */
export function LeadsList(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const filters = useLeadFiltersStore((s) => s.list);
  const update = useLeadFiltersStore((s) => s.updateList);
  const clear = useLeadFiltersStore((s) => s.clearList);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const query = leadsHooks.useLeadPages(filters);
  const stages = actionsHooks.useStages();
  const stageByKey = useMemo(() => new Map((stages.data ?? []).map((s) => [s.key, s])), [stages.data]);
  const leads = query.data?.pages.flatMap((p) => p.data) ?? [];
  const total = query.data?.pages[0]?.total;
  const activeCount = countActiveFilters(filters);
  const searching = Boolean(filters.q) || activeCount > 0;

  const open = useCallback((lead: LeadListItemDTO) => router.push(`/leads/${lead.id}`), [router]);
  const search = useCallback((q: string | undefined) => update({ q }), [update]);

  let body: ReactElement;
  if (isApiError(query.error) && query.error.status === 403) {
    body = <StateMessage {...NO_LEADS_ACCESS} />;
  } else if (query.isPending) {
    body = <SkeletonRows label="Cargando leads" />;
  } else if (query.isError && leads.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar los leads"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else if (leads.length === 0) {
    body = searching ? (
      <StateMessage
        title="Ningún lead coincide"
        description="Prueba con otro nombre o teléfono, o quita algún filtro."
        action={activeCount > 0 ? { label: 'Quitar filtros', onPress: clear } : undefined}
      />
    ) : (
      <StateMessage
        title="Todavía no tienes leads"
        description="Crea uno desde una conversación con «Nuevo lead» y síguelo aquí por el embudo."
      />
    );
  } else {
    body = (
      <FlashList
        testID="leads-list"
        data={leads}
        keyExtractor={(l) => l.id}
        renderItem={({ item }) => <LeadRow lead={item} stage={stageByKey.get(item.estado)} onPress={open} />}
        ItemSeparatorComponent={() => <View className="ml-6 h-px bg-border" />}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        keyboardDismissMode="on-drag"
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
    <View className="flex-1">
      <OfflineBanner />
      <View className="flex-row items-center gap-2 px-6 pb-2 pt-1">
        <SearchField value={filters.q} onSearch={search} placeholder="Buscar por nombre o teléfono" testID="leads-search" />
        <Pressable
          testID="leads-filters"
          accessibilityRole="button"
          accessibilityLabel={activeCount > 0 ? `Filtros, ${activeCount} aplicados` : 'Filtros'}
          onPress={() => setFiltersOpen(true)}
          className={cn(
            'h-12 flex-row items-center gap-1.5 rounded-md border px-3',
            activeCount > 0 ? 'border-primary bg-primary/10' : 'border-input bg-background active:bg-accent',
          )}
        >
          <SlidersHorizontal size={18} color={activeCount > 0 ? colors.primary : colors.foreground} />
          {activeCount > 0 ? (
            <Text className="text-sm font-semibold tabular-nums text-primary">{activeCount}</Text>
          ) : null}
        </Pressable>
      </View>
      {total !== undefined && leads.length > 0 ? (
        <Text className="px-6 pb-1 text-xs text-muted-foreground" accessibilityLiveRegion="polite">
          {total === 1 ? '1 lead' : `${total.toLocaleString('es-CO')} leads`}
        </Text>
      ) : null}
      <View className="flex-1">{body}</View>
      <LeadFiltersSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onChange={update}
        onClear={clear}
        mode="list"
      />
    </View>
  );
}
