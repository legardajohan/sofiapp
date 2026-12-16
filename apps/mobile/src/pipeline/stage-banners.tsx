import { formatInteger } from '@sofiapp/core';
import type { PipelineColumnDTO, PipelineFilters } from '@sofiapp/shared/leads';
import { memo, useCallback, useEffect, useRef, type ReactElement } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { AgendaBanner } from './agenda-page';
import { useStageTotal } from './stage-page';

type Seed = { limit: number; updatedAt: number };

/** Fixed width, so every stage reads as the same kind of banner and about three fit on a phone. */
const BANNER_WIDTH = 124;

/** «1 lead» / «N leads», for the banner's spoken label. */
function leadsLabel(total: number): string {
  return total === 1 ? '1 lead' : `${formatInteger(total)} leads`;
}

/**
 * One stage as a banner: its own color as a bar on the leading edge, its name, and its live total
 * with its unit. Selection is only the primary outline and tint, so the stage color never competes
 * with it. Classes only swap colors: a toggled `shadow-*` would make NativeWind rebuild the
 * Pressable (see `leads-tab.tsx`).
 */
const StageBanner = memo(function StageBanner({
  column,
  selected,
  filters,
  seed,
  onPress,
  onLongPress,
  onLayout,
}: {
  column: PipelineColumnDTO;
  selected: boolean;
  filters: PipelineFilters;
  seed: Seed;
  onPress(): void;
  onLongPress?: () => void;
  onLayout(event: LayoutChangeEvent): void;
}): ReactElement {
  const total = useStageTotal(column, filters, seed);
  const { etapa } = column;
  return (
    <Pressable
      testID={`stage-banner-${etapa.key}`}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={`${etapa.label}, ${leadsLabel(total)}${etapa.esSalida ? ', etapa de salida' : ''}`}
      accessibilityHint={onLongPress ? 'Mantén pulsado para editar o eliminar la etapa' : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      onLayout={onLayout}
      style={{ width: BANNER_WIDTH, borderCurve: 'continuous' }}
      className={cn(
        'flex-row overflow-hidden rounded-xl border active:opacity-80',
        selected ? 'border-primary bg-primary/10' : 'border-border bg-card',
      )}
    >
      <View className="bg-muted-foreground" style={{ width: 4, backgroundColor: etapa.color }} />
      <View className="flex-1 gap-0.5 px-3 py-2.5">
        <Text
          className={cn('text-sm font-medium', selected ? 'text-foreground' : 'text-muted-foreground')}
          numberOfLines={1}
        >
          {etapa.label}
        </Text>
        <View className="flex-row gap-1" style={{ alignItems: 'baseline' }}>
          <Text testID={`stage-total-${etapa.key}`} className="text-xl font-semibold tabular-nums text-foreground">
            {formatInteger(total)}
          </Text>
          <Text className="text-xs text-muted-foreground">{total === 1 ? 'lead' : 'leads'}</Text>
        </View>
      </View>
    </Pressable>
  );
});

/**
 * The stages of the board as a strip of banners (replaces the page dots): every stage with its
 * color and total in sight, the current one outlined and kept in view. Tapping one jumps to it.
 * `index` counts pages: with `agenda`, page 0 is «Pendientes» and the stages start at 1.
 */
export function StageBanners({
  columns,
  index,
  filters,
  seed,
  onJump,
  onLongPress,
  agenda = false,
}: {
  columns: readonly PipelineColumnDTO[];
  /** «Pendientes» goes first (page 0) and the stages follow. */
  agenda?: boolean;
  index: number;
  filters: PipelineFilters;
  seed: Seed;
  onJump(index: number): void;
  /** Stage options (edit, archive, delete), for the roles that may configure the funnel. */
  onLongPress?: (key: string) => void;
}): ReactElement {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offsets = useRef<number[]>([]);

  const reveal = useCallback((x: number, animated: boolean) => {
    scrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated });
  }, []);

  // Keep the current banner in view when the board is swiped. A banner that is not laid out yet
  // (a stage just created) has no offset: its own onLayout reveals it below.
  useEffect(() => {
    const x = offsets.current[index];
    if (x !== undefined) reveal(x, true);
  }, [index, reveal]);

  return (
    <ScrollView
      ref={scrollRef}
      testID="stage-banners"
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      // A horizontal ScrollView in a column grows to fill it; the strip is only as tall as a banner.
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}
    >
      {agenda ? (
        <AgendaBanner
          selected={index === 0}
          onPress={() => onJump(0)}
          onLayout={(event) => {
            const { x } = event.nativeEvent.layout;
            offsets.current[0] = x;
            if (index === 0) reveal(x, false);
          }}
        />
      ) : null}
      {columns.map((column, c) => {
        const i = agenda ? c + 1 : c;
        return (
        <StageBanner
          key={column.etapa.key}
          column={column}
          selected={i === index}
          filters={filters}
          seed={seed}
          onPress={() => onJump(i)}
          onLongPress={onLongPress ? () => onLongPress(column.etapa.key) : undefined}
          onLayout={(event) => {
            const { x } = event.nativeEvent.layout;
            offsets.current[i] = x;
            if (i === index) reveal(x, false);
          }}
        />
        );
      })}
    </ScrollView>
  );
}
