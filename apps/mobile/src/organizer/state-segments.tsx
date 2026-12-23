import type { OrganizerCountsDTO } from '@sofiapp/shared/organizer';
import type { ReactElement } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import type { OrganizerView } from './filters.store';

/** The web's tabs, in its order and with its names. */
export const VIEWS: readonly { view: OrganizerView; label: string }[] = [
  { view: 'pendiente', label: 'Próximos' },
  { view: 'vencido', label: 'Vencidos' },
  { view: 'pospuesto', label: 'Pospuestos' },
  { view: 'cerrado', label: 'Cerrados' },
  { view: 'historial', label: 'Historial' },
];

interface StateSegmentsProps {
  value: OrganizerView;
  counts: OrganizerCountsDTO | undefined;
  onChange(view: OrganizerView): void;
}

/** One state at a time, each with its count; overdue ones stand out only when there are some. */
export function StateSegments({ value, counts, onChange }: StateSegmentsProps): ReactElement {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      contentContainerClassName="gap-2 px-6 py-2"
    >
      {VIEWS.map(({ view, label }) => {
        const selected = view === value;
        const count = view === 'historial' ? undefined : counts?.[view];
        const urgent = view === 'vencido' && (count ?? 0) > 0;
        return (
          <Pressable
            key={view}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={count === undefined ? label : `${label}: ${count}`}
            testID={`organizer-view-${view}`}
            onPress={() => onChange(view)}
            className={cn(
              'min-h-11 flex-row items-center gap-1.5 rounded-full border px-4',
              selected ? 'border-primary bg-primary' : 'border-border bg-background active:bg-accent',
            )}
          >
            <Text className={cn('text-sm font-medium', selected ? 'text-primary-foreground' : 'text-foreground')}>
              {label}
            </Text>
            {count !== undefined ? (
              <View
                className={cn(
                  'min-w-5 items-center rounded-full px-1.5',
                  urgent && !selected ? 'bg-destructive-subtle' : selected ? 'bg-primary-foreground/20' : 'bg-muted',
                )}
              >
                <Text
                  className={cn(
                    'text-xs font-semibold',
                    selected ? 'text-primary-foreground' : urgent ? 'text-destructive' : 'text-muted-foreground',
                  )}
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
