import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { isApiError, refreshPipeline } from '@sofiapp/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { countActiveFilters } from '@sofiapp/core';
import type { DeleteReason, LeadListItemDTO, PipelineColumnDTO } from '@sofiapp/shared/leads';
import { useRouter } from 'expo-router';
import { Pencil, SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Pressable,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { showToast } from '@/components/toast';
import { Text } from '@/components/ui/text';
import { ChoiceSheet } from '@/leads/choice-sheet';
import { DeleteLeadSheet } from '@/leads/delete-lead-sheet';
import { LeadFiltersSheet } from '@/leads/filters-sheet';
import { leadsHooks, useCanMutate, useLeadFiltersStore } from '@/leads/hooks';
import { NO_LEADS_ACCESS } from '@/leads/leads-list';
import { OfflineActionHint } from '@/leads/lead-ui';
import { mobileErrorMessage } from '@/lib/errors';
import { useCanUseOrganizer } from '@/organizer/hooks';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { AgendaPage } from './agenda-page';
import { LeadPendingsSheet } from './lead-pendings';
import { StageBanners } from './stage-banners';
import { StagePage } from './stage-page';

/**
 * The board (MOB-14 D10): one stage per screen, swiped sideways, with its real total. «Mover a…»
 * moves a lead at once and puts it back if the API says no. With `onStageOptions` (roles that may
 * configure the funnel), the stage in front can be edited, archived or deleted: from the button
 * beside «Filtros», or with a long press on its banner.
 */
/** A page of the board: the reminders agenda (first, in gold) or a stage with its leads. */
type BoardPage = { kind: 'agenda'; key: 'agenda' } | { kind: 'stage'; key: string; column: PipelineColumnDTO };

export function PipelineBoard({ onStageOptions }: { onStageOptions?(key: string): void } = {}): ReactElement {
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
  const remove = leadsHooks.useDeleteLead();
  const listRef = useRef<FlashListRef<BoardPage>>(null);
  const agenda = useCanUseOrganizer();
  const [index, setIndex] = useState(0);
  const [pageHeight, setPageHeight] = useState(0);
  const [moving, setMoving] = useState<LeadListItemDTO | null>(null);
  const [pendingsFor, setPendingsFor] = useState<LeadListItemDTO | null>(null);
  const [deleting, setDeleting] = useState<LeadListItemDTO | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const columns = useMemo(() => board.data?.columnas ?? [], [board.data]);
  // The reminders of the leads' notes open the board, for whoever may read them (MOB-15).
  const pages = useMemo<BoardPage[]>(
    () => [
      ...(agenda ? [{ kind: 'agenda' as const, key: 'agenda' as const }] : []),
      ...columns.map((column) => ({ kind: 'stage' as const, key: column.etapa.key, column })),
    ],
    [agenda, columns],
  );
  const activeCount = countActiveFilters(filters);
  const limit = board.data?.limit ?? 20;
  const seed = useMemo(() => ({ limit, updatedAt: board.dataUpdatedAt }), [limit, board.dataUpdatedAt]);

  const open = useCallback((lead: LeadListItemDTO) => router.push(`/leads/${lead.id}`), [router]);

  const onScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    },
    [width],
  );

  // Every page is one screen wide, so a jump is an offset (no per-item layout to look up).
  const jump = useCallback(
    (i: number) => {
      setIndex(i);
      listRef.current?.scrollToOffset({ offset: i * width, animated: true });
    },
    [width],
  );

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

  // Same flow as the lead's detail: a reason, then a confirmation. The board and the banners
  // refresh from the API (`invalidateLeads`), so the card leaves its stage and the total drops.
  function deleteLead(reason: DeleteReason): void {
    if (!deleting) return;
    const lead = deleting;
    setDeleting(null);
    remove.mutate(
      { id: lead.id, motivo: reason },
      {
        onSuccess: () => showToast('Lead eliminado', `${lead.nombre} salió del embudo.`),
        onError: (error) => Alert.alert('No se pudo eliminar el lead', mobileErrorMessage(error, 'Inténtalo de nuevo.')),
      },
    );
  }

  // Where the board is: the banners show every stage, this line says which one is in front.
  const current = Math.min(index, Math.max(pages.length - 1, 0));
  const page = pages[current];
  const shown = page?.kind === 'stage' ? page.column.etapa : undefined;
  const stageNumber = agenda ? current : current + 1;
  let position: string | null = null;
  if (page?.kind === 'agenda') position = 'Recordatorios de tus leads, por fecha';
  else if (shown) position = `Etapa ${stageNumber} de ${columns.length}${shown.esSalida ? ', de salida' : ''}`;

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
        description="Crea la primera con el botón + de arriba o en Más › Etapas."
      />
    );
  } else {
    body = (
      <View className="flex-1">
        <StageBanners
          columns={columns}
          index={current}
          filters={filters}
          seed={seed}
          onJump={jump}
          onLongPress={onStageOptions}
          agenda={agenda}
        />
        <View
          testID="pipeline-viewport"
          className="flex-1"
          onLayout={(event: LayoutChangeEvent) => setPageHeight(Math.round(event.nativeEvent.layout.height))}
        >
          {pageHeight > 0 ? (
            <FlashList
              ref={listRef}
              testID="pipeline-pages"
              data={pages}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(p) => p.key}
              getItemType={(p) => p.kind}
              onMomentumScrollEnd={onScrollEnd}
              renderItem={({ item }) =>
                item.kind === 'agenda' ? (
                  <AgendaPage width={width} height={pageHeight} />
                ) : (
                <StagePage
                  column={item.column}
                  filters={filters}
                  seed={seed}
                  width={width}
                  height={pageHeight}
                  canMove={canMutate}
                  onOpen={open}
                  onMove={setMoving}
                  onPendings={setPendingsFor}
                  onDelete={setDeleting}
                  onRefresh={() => void refreshPipeline(queryClient)}
                  refreshing={board.isRefetching}
                />
                )
              }
            />
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1">
      <OfflineBanner />
      <View className="flex-row items-center gap-2 px-6 pb-2 pt-1">
        <Text testID="pipeline-position" accessibilityLiveRegion="polite" className="flex-1 text-sm text-muted-foreground">
          {position}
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
        {onStageOptions && shown ? (
          <Pressable
            testID="stage-options"
            accessibilityRole="button"
            accessibilityLabel={`Opciones de la etapa «${shown.label}»`}
            accessibilityHint="Editar, archivar o eliminar la etapa"
            onPress={() => onStageOptions(shown.key)}
            className="h-11 w-11 items-center justify-center rounded-md border border-input bg-background active:bg-accent"
          >
            <Pencil size={18} color={colors.foreground} />
          </Pressable>
        ) : null}
      </View>
      {canMutate ? null : <OfflineActionHint className="px-6 pb-2" />}
      <View className="flex-1">{body}</View>
      <LeadPendingsSheet lead={pendingsFor} onClose={() => setPendingsFor(null)} />
      <DeleteLeadSheet
        open={deleting !== null}
        leadName={deleting?.nombre ?? ''}
        pending={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={deleteLead}
      />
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
