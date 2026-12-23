import { FlashList } from '@shopify/flash-list';
import { isApiError } from '@sofiapp/api-client';
import { dayLabel, formatInteger } from '@sofiapp/core';
import type { OrganizerItemDTO, OrganizerState } from '@sofiapp/shared/organizer';
import { useRouter } from 'expo-router';
import { CalendarClock } from 'lucide-react-native';
import { memo, useMemo, type ReactElement } from 'react';
import { Pressable, RefreshControl, View, type LayoutChangeEvent } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { organizerHooks } from '@/organizer/hooks';
import { StateBadge } from '@/organizer/state-badge';
import { useThemeColors } from '@/theme/use-theme-colors';
import { AGENDA_COLOR, groupAgenda, type AgendaSection } from './agenda';

const OPEN_STATES: readonly OrganizerState[] = ['vencido', 'pendiente', 'pospuesto'];
const NO_FILTERS = {};

/** Same width as a stage banner (`stage-banners.tsx`). */
const BANNER_WIDTH = 124;

/** The gold as a soft wash behind the banner: the stage color at ~15 % over the card. */
const GOLD_WASH = `${AGENDA_COLOR}26`;

/** How many reminders are still open: the banner's number. */
function useOpenCount(): { open: number; overdue: number } {
  const counts = organizerHooks.useCounts(NO_FILTERS);
  const data = counts.data;
  if (!data) return { open: 0, overdue: 0 };
  return { open: OPEN_STATES.reduce((sum, state) => sum + (data[state] ?? 0), 0), overdue: data.vencido ?? 0 };
}

/**
 * The first banner of the board: «Pendientes», in gold so it never passes for a stage of leads.
 * Its number is how many reminders of the leads' notes are open; red text when some are overdue.
 */
export const AgendaBanner = memo(function AgendaBanner({
  selected,
  onPress,
  onLayout,
}: {
  selected: boolean;
  onPress(): void;
  onLayout(event: LayoutChangeEvent): void;
}): ReactElement {
  const { open, overdue } = useOpenCount();
  return (
    <Pressable
      testID="stage-banner-agenda"
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={`Pendientes, ${open === 1 ? '1 abierto' : `${formatInteger(open)} abiertos`}${overdue > 0 ? `, ${overdue} vencido${overdue === 1 ? '' : 's'}` : ''}`}
      onPress={onPress}
      onLayout={onLayout}
      style={{ width: BANNER_WIDTH, borderCurve: 'continuous', backgroundColor: GOLD_WASH }}
      className={cn('flex-row overflow-hidden rounded-xl border active:opacity-80', selected ? 'border-primary' : 'border-border')}
    >
      <View className="bg-muted-foreground" style={{ width: 4, backgroundColor: AGENDA_COLOR }} />
      <View className="flex-1 gap-0.5 px-3 py-2.5">
        <View className="flex-row items-center gap-1.5">
          <CalendarClock size={14} color={AGENDA_COLOR} />
          <Text className="flex-1 text-sm font-medium text-foreground" numberOfLines={1}>
            Pendientes
          </Text>
        </View>
        <View className="flex-row gap-1" style={{ alignItems: 'baseline' }}>
          <Text testID="stage-total-agenda" className="text-xl font-semibold tabular-nums text-foreground">
            {formatInteger(open)}
          </Text>
          <Text className={cn('text-xs', overdue > 0 ? 'text-destructive' : 'text-muted-foreground')} numberOfLines={1}>
            {overdue > 0 ? `${overdue} vencido${overdue === 1 ? '' : 's'}` : open === 1 ? 'abierto' : 'abiertos'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

/** One reminder in the agenda: the time in a column, then the lead and the note. */
const AgendaRow = memo(function AgendaRow({
  item,
  showDay,
  onPress,
}: {
  item: OrganizerItemDTO;
  /** Overdue reminders come from several days: say which. */
  showDay: boolean;
  onPress(item: OrganizerItemDTO): void;
}): ReactElement {
  const lead = item.cliente?.nombre ?? item.cliente?.telefono ?? 'Sin nombre';
  const time = item.programadoHora ?? 'Todo el día';
  return (
    <Pressable
      testID={`agenda-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${showDay ? `${dayLabel(item.programadoDia)}, ` : ''}${time}. ${lead}. ${item.descripcion}`}
      accessibilityHint="Abre el pendiente"
      onPress={() => onPress(item)}
      className="mx-4 flex-row gap-3 rounded-xl border border-border bg-card px-4 py-3 active:bg-accent"
      style={{ borderCurve: 'continuous' }}
    >
      <View style={{ width: 64 }}>
        <Text
          className={cn(
            'font-semibold tabular-nums text-foreground',
            item.programadoHora ? 'text-base' : 'text-xs text-muted-foreground',
          )}
        >
          {time}
        </Text>
        {showDay ? <Text className="text-xs text-muted-foreground">{dayLabel(item.programadoDia)}</Text> : null}
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-sm font-semibold" numberOfLines={1}>
            {lead}
          </Text>
          {item.estado === 'pendiente' ? null : <StateBadge state={item.estado} />}
        </View>
        <Text className="text-sm text-muted-foreground" numberOfLines={3}>
          {item.descripcion}
        </Text>
      </View>
    </Pressable>
  );
});

type AgendaEntry =
  | { type: 'header'; key: string; section: AgendaSection }
  | { type: 'row'; key: string; item: OrganizerItemDTO; overdue: boolean };

/**
 * The board's first page (MOB-15): the open reminders of the leads' notes in time order, the note
 * with its day and time. Each one opens its pending task in the Organizer.
 */
export function AgendaPage({ width, height }: { width: number; height: number }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const overdue = organizerHooks.useList('vencido', NO_FILTERS, 1);
  const pending = organizerHooks.useList('pendiente', NO_FILTERS, 1);
  const postponed = organizerHooks.useList('pospuesto', NO_FILTERS, 1);
  const queries = [overdue, pending, postponed];

  const items = queries.flatMap((q) => q.data?.data ?? []);
  const total = queries.reduce((sum, q) => sum + (q.data?.total ?? 0), 0);
  const entries = useMemo<AgendaEntry[]>(
    () =>
      groupAgenda(items).flatMap((section) => [
        { type: 'header' as const, key: `h-${section.key}`, section },
        ...section.items.map((item) => ({ type: 'row' as const, key: item.id, item, overdue: section.overdue })),
      ]),
    // `items` is a new array each render; the data underneath is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overdue.data, pending.data, postponed.data],
  );
  const refetch = (): void => queries.forEach((q) => void q.refetch());

  let content: ReactElement;
  if (queries.some((q) => isApiError(q.error) && q.error.status === 403)) {
    content = <StateMessage title="Los pendientes no están disponibles para tu rol" />;
  } else if (queries.some((q) => q.isPending)) {
    content = <SkeletonRows label="Cargando los pendientes" count={4} />;
  } else if (queries.some((q) => q.isError) && items.length === 0) {
    content = (
      <StateMessage
        title="No se pudieron cargar los pendientes"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: refetch }}
      />
    );
  } else if (entries.length === 0) {
    content = (
      <StateMessage
        title="No hay recordatorios abiertos"
        description="Cuando agregues una nota con recordatorio en un lead, aparecerá aquí con su fecha y hora."
      />
    );
  } else {
    content = (
      <FlashList
        testID="agenda-list"
        data={entries}
        keyExtractor={(entry) => entry.key}
        getItemType={(entry) => entry.type}
        nestedScrollEnabled
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={({ item: entry }) =>
          entry.type === 'header' ? (
            <View className="flex-row items-center gap-2 px-6 pb-2 pt-3" accessibilityRole="header">
              <Text className={cn('text-sm font-semibold', entry.section.overdue ? 'text-destructive' : 'text-foreground')}>
                {entry.section.title}
              </Text>
              <Text className="text-xs tabular-nums text-muted-foreground">{entry.section.items.length}</Text>
            </View>
          ) : (
            <View className="pb-2">
              <AgendaRow item={entry.item} showDay={entry.overdue} onPress={(item) => router.push(`/organizer/${item.id}`)} />
            </View>
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={queries.some((q) => q.isRefetching)}
            onRefresh={refetch}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListFooterComponent={
          total > items.length ? (
            <View className="items-center px-6 pt-2">
              <Button variant="outline" testID="agenda-see-all" onPress={() => router.navigate('/organizer')}>
                <Text>{`Ver los ${formatInteger(total)} en el Organizador`}</Text>
              </Button>
            </View>
          ) : null
        }
      />
    );
  }

  return (
    <View style={{ width, height }} testID="stage-agenda">
      {content}
    </View>
  );
}
