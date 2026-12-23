import type { CampaignState } from '@sofiapp/shared/campaigns';
import type { ReactElement } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/** The states worth filtering by on the phone, in the order a campaign lives them. */
const FILTERS: readonly { value: CampaignState | undefined; label: string }[] = [
  { value: undefined, label: 'Todas' },
  { value: 'en_curso', label: 'Enviando' },
  { value: 'programada', label: 'Programadas' },
  { value: 'pausada', label: 'En pausa' },
  { value: 'completada', label: 'Completadas' },
  { value: 'cancelada', label: 'Canceladas' },
  { value: 'fallida', label: 'Fallidas' },
  { value: 'borrador', label: 'Borradores' },
];

export function StateFilter({
  value,
  onChange,
}: {
  value: CampaignState | undefined;
  onChange(state: CampaignState | undefined): void;
}): ReactElement {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      contentContainerClassName="gap-2 px-6 py-2"
      className="grow-0"
    >
      {FILTERS.map((filter) => {
        const selected = filter.value === value;
        return (
          <Pressable
            key={filter.label}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={`campaigns-filter-${filter.value ?? 'all'}`}
            onPress={() => onChange(filter.value)}
            className={cn(
              'min-h-11 justify-center rounded-full border px-4',
              selected ? 'border-primary bg-primary' : 'border-border bg-background active:bg-accent',
            )}
          >
            <Text className={cn('text-sm font-medium', selected ? 'text-primary-foreground' : 'text-foreground')}>
              {filter.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
