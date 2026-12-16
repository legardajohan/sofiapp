import { FlashList } from '@shopify/flash-list';
import { formatInteger } from '@sofiapp/core';
import type { LeadListItemDTO, PipelineColumnDTO, PipelineFilters } from '@sofiapp/shared/leads';
import type { ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { StateMessage } from '@/components/list-states';
import { Text } from '@/components/ui/text';
import { leadsHooks } from '@/leads/hooks';
import { StageDot } from '@/leads/lead-ui';
import { useThemeColors } from '@/theme/use-theme-colors';
import { PipelineCard } from './pipeline-card';

/**
 * One stage of the board, one screen wide (MOB-14 D5, D10): its color, name and real total on top,
 * then its leads, loading more at the end of the list.
 */
export function StagePage({
  column,
  filters,
  seed,
  width,
  canMove,
  position,
  onOpen,
  onMove,
  onRefresh,
  refreshing,
}: {
  column: PipelineColumnDTO;
  filters: PipelineFilters;
  seed: { limit: number; updatedAt: number };
  width: number;
  canMove: boolean;
  position: string;
  onOpen(lead: LeadListItemDTO): void;
  onMove(lead: LeadListItemDTO): void;
  onRefresh(): void;
  refreshing: boolean;
}): ReactElement {
  const colors = useThemeColors();
  const query = leadsHooks.useStageLeads(column, filters, seed);
  const leads = query.data?.pages.flatMap((p) => p.data) ?? column.leads;
  const total = query.data?.pages[0]?.total ?? column.total;
  const { etapa } = column;

  return (
    <View style={{ width }} className="flex-1" testID={`stage-${etapa.key}`}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${etapa.label}, ${total === 1 ? '1 lead' : `${total} leads`}, etapa ${position}${etapa.esSalida ? ', etapa de salida' : ''}`}
        className="mx-4 mb-3 flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
      >
        <StageDot color={etapa.color} size={12} />
        <View className="flex-1">
          <Text className="text-lg font-semibold" numberOfLines={1}>
            {etapa.label}
          </Text>
          <Text className="text-xs text-muted-foreground">
            {etapa.esSalida ? `Etapa de salida, ${position}` : `Etapa ${position}`}
          </Text>
        </View>
        <Text testID={`stage-total-${etapa.key}`} className="text-2xl font-semibold tabular-nums">
          {formatInteger(total)}
        </Text>
      </View>
      {leads.length === 0 ? (
        <StateMessage
          title="Sin leads en esta etapa"
          description="Cuando muevas un lead aquí, aparecerá en esta lista."
        />
      ) : (
        <FlashList
          data={leads}
          keyExtractor={(l) => l.id}
          renderItem={({ item }) => <PipelineCard lead={item} canMove={canMove} onOpen={onOpen} onMove={onMove} />}
          ItemSeparatorComponent={() => <View className="h-2" />}
          nestedScrollEnabled
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
          }
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <ActivityIndicator className="py-4" color={colors.mutedForeground} accessibilityLabel="Cargando más leads" />
            ) : null
          }
        />
      )}
    </View>
  );
}
