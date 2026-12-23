import { FlashList } from '@shopify/flash-list';
import type { LeadListItemDTO, PipelineColumnDTO, PipelineFilters } from '@sofiapp/shared/leads';
import type { ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { StateMessage } from '@/components/list-states';
import { leadsHooks } from '@/leads/hooks';
import { useThemeColors } from '@/theme/use-theme-colors';
import { PipelineCard } from './pipeline-card';

/** A stage's live total: the loaded pages' count once there are any, the board's seed before. */
export function useStageTotal(
  column: PipelineColumnDTO,
  filters: PipelineFilters,
  seed: { limit: number; updatedAt: number },
): number {
  const query = leadsHooks.useStageLeads(column, filters, seed);
  return query.data?.pages[0]?.total ?? column.total;
}

/**
 * One stage of the board, one screen wide (MOB-14 D5, D10): its color, name and real total on top,
 * then its leads, loading more at the end of the list.
 */
export function StagePage({
  column,
  filters,
  seed,
  width,
  height,
  canMove,
  onOpen,
  onMove,
  onPendings,
  onDelete,
  onRefresh,
  refreshing,
}: {
  column: PipelineColumnDTO;
  filters: PipelineFilters;
  seed: { limit: number; updatedAt: number };
  width: number;
  /** The board's measured height: a vertical list inside a horizontal one needs a bounded box. */
  height: number;
  canMove: boolean;
  onOpen(lead: LeadListItemDTO): void;
  onMove(lead: LeadListItemDTO): void;
  onPendings(lead: LeadListItemDTO): void;
  onDelete(lead: LeadListItemDTO): void;
  onRefresh(): void;
  refreshing: boolean;
}): ReactElement {
  const colors = useThemeColors();
  const query = leadsHooks.useStageLeads(column, filters, seed);
  const leads = query.data?.pages.flatMap((p) => p.data) ?? column.leads;
  const { etapa } = column;

  return (
    <View style={{ width, height }} testID={`stage-${etapa.key}`}>
      {leads.length === 0 ? (
        <StateMessage
          title="Sin leads en esta etapa"
          description="Cuando muevas un lead aquí, aparecerá en esta lista."
        />
      ) : (
        <FlashList
          data={leads}
          keyExtractor={(l) => l.id}
          renderItem={({ item }) => <PipelineCard lead={item} canMove={canMove} onOpen={onOpen} onMove={onMove} onPendings={onPendings} onDelete={onDelete} />}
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
