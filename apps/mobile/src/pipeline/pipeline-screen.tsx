import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { isApiError, refreshPipeline } from '@sofiapp/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { countActiveFilters } from '@sofiapp/core';
import type { LeadListItemDTO, PipelineColumnDTO } from '@sofiapp/shared/leads';
import { useRouter } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useRef, useState, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Pressable,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Text } from '@/components/ui/text';
import { ChoiceSheet } from '@/leads/choice-sheet';
import { LeadFiltersSheet } from '@/leads/filters-sheet';
import { leadsHooks, useCanMutate, useLeadFiltersStore } from '@/leads/hooks';
import { NO_LEADS_ACCESS } from '@/leads/leads-list';
import { OfflineActionHint } from '@/leads/lead-ui';
import { mobileErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { StagePage } from './stage-page';

/** Page dots: where you are among the stages; each one jumps to its stage. */
function PageDots({
  columns,
  index,
  onJump,
}: {
  columns: readonly PipelineColumnDTO[];
  index: number;
  onJump(index: number): void;
}): ReactElement {
  return (
    <View className="flex-row flex-wrap items-center justify-center gap-1 pb-2">
      {columns.map((column, i) => (
        <Pressable
          key={column.etapa.key}
          testID={`stage-dot-${column.etapa.key}`}
          accessibilityRole="button"
          accessibilityLabel={`Ir a ${column.etapa.label}`}
          accessibilityState={{ selected: i === index }}
          hitSlop={6}
          onPress={() => onJump(i)}
          className="h-6 items-center justify-center px-0.5"
        >
          <View className={cn('h-2 rounded-full', i === index ? 'w-5 bg-primary' : 'w-2 bg-border')} />
        </Pressable>
      ))}
    </View>
  );
}

/**
 * The board (MOB-14 D10): one stage per screen, swiped sideways, with its real total. «Mover a…»
 * moves a lead at once and puts it back if the API says no.
 */
export function PipelineBoard(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const canMutate = useCanMutate();
  const filters = useLeadFiltersStore((s) => s.board);
  const update = useLeadFiltersStore((s) => s.updateBoard);
  const clear = useLeadFiltersStore((s) => s.clearBoard);
  const board = leadsHooks.usePipeline(filters);
  const move = leadsHooks.useMoveStage(filters);
  const listRef = useRef<FlashListRef<PipelineColumnDTO>>(null);
  const [index, setIndex] = useState(0);
  const [moving, setMoving] = useState<LeadListItemDTO | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const columns = board.data?.columnas ?? [];
  const activeCount = countActiveFilters(filters);
  const seed = { limit: board.data?.limit ?? 20, updatedAt: board.dataUpdatedAt };

  const open = useCallback((lead: LeadListItemDTO) => router.push(`/leads/${lead.id}`), [router]);

  const onScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    },
    [width],
  );

  const jump = useCallback((i: number) => {
    setIndex(i);
    listRef.current?.scrollToIndex({ index: i, animated: true });
  }, []);

  function moveTo(estado: string): void {
    if (!moving) return;
    const lead = moving;
    const target = columns.find((c) => c.etapa.key === estado)?.etapa.label ?? estado;
    setMoving(null);
    move.mutate(
      { lead, estado },
      {
        onSuccess: () => AccessibilityInfo.announceForAccessibility(`${lead.nombre} movido a ${target}`),
        onError: (error) =>
          Alert.alert('No se pudo mover el lead', mobileErrorMessage(error, 'Volvió a su etapa. Inténtalo de nuevo.')),
      },
    );
  }

  let body: ReactElement;
  if (isApiError(board.error) && board.error.status === 403) {
    body = <StateMessage {...NO_LEADS_ACCESS} />;
  } else if (board.isPending) {
    body = <SkeletonRows label="Cargando el embudo" count={5} />;
  } else if (board.isError && columns.length === 0) {
    body = (
      <StateMessage
        title="No se pudo cargar el embudo"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void board.refetch() }}
      />
    );
  } else if (columns.length === 0) {
    body = (
      <StateMessage
        title="Tu embudo no tiene etapas activas"
        description="Las etapas se configuran desde la versión web."
      />
    );
  } else {
    const current = Math.min(index, columns.length - 1);
    body = (
      <View className="flex-1">
        <PageDots columns={columns} index={current} onJump={jump} />
        <FlashList
          ref={listRef}
          testID="pipeline-pages"
          data={columns}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(c) => c.etapa.key}
          onMomentumScrollEnd={onScrollEnd}
          renderItem={({ item, index: i }) => (
            <StagePage
              column={item}
              filters={filters}
              seed={seed}
              width={width}
              canMove={canMutate}
              position={`${i + 1} de ${columns.length}`}
              onOpen={open}
              onMove={setMoving}
              onRefresh={() => void refreshPipeline(queryClient)}
              refreshing={board.isRefetching}
            />
          )}
        />
      </View>
    );
  }

  return (
    <View className="flex-1">
      <OfflineBanner />
      <View className="flex-row items-center gap-2 px-6 pb-2 pt-1">
        <Text className="flex-1 text-sm text-muted-foreground">
          {canMutate ? 'Desliza para cambiar de etapa.' : null}
        </Text>
        <Pressable
          testID="pipeline-filters"
          accessibilityRole="button"
          accessibilityLabel={activeCount > 0 ? `Filtros, ${activeCount} aplicados` : 'Filtros'}
          onPress={() => setFiltersOpen(true)}
          className={cn(
            'h-11 flex-row items-center gap-1.5 rounded-md border px-3',
            activeCount > 0 ? 'border-primary bg-primary/10' : 'border-input bg-background active:bg-accent',
          )}
        >
          <SlidersHorizontal size={18} color={activeCount > 0 ? colors.primary : colors.foreground} />
          <Text className={cn('text-sm font-medium', activeCount > 0 ? 'text-primary' : 'text-foreground')}>
            {activeCount > 0 ? `Filtros ${activeCount}` : 'Filtros'}
          </Text>
        </Pressable>
      </View>
      {canMutate ? null : <OfflineActionHint className="px-6 pb-2" />}
      <View className="flex-1">{body}</View>
      <ChoiceSheet
        open={moving !== null}
        onClose={() => setMoving(null)}
        title="Mover a…"
        description={moving ? moving.nombre : undefined}
        choices={columns.map((c) => ({
          key: c.etapa.key,
          label: c.etapa.label,
          color: c.etapa.color,
          hint: c.etapa.esSalida ? 'Etapa de salida' : undefined,
        }))}
        current={moving?.estado ?? null}
        onSelect={moveTo}
        testIDPrefix="move-option"
      />
      <LeadFiltersSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onChange={update}
        onClear={clear}
        mode="board"
      />
    </View>
  );
}

/** `/pipeline` (the «Más» entry): the same board, under the native header. */
export function PipelineScreen(): ReactElement {
  const colors = useThemeColors();
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="flex-1 pt-2">
        <PipelineBoard />
      </View>
    </SafeAreaView>
  );
}
