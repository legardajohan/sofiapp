import type { ReactElement } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export interface ChipOption<T extends string | number> {
  value: T;
  label: string;
}

interface ChipsProps<T extends string | number> {
  options: readonly ChipOption<T>[];
  value: NoInfer<T>;
  onChange(value: NoInfer<T>): void;
  /** What the group chooses, for the screen reader. */
  label: string;
  testID: string;
  /** Scroll sideways when they may not fit (the period); wrap otherwise. */
  scroll?: boolean;
}

/** A single choice among a few options shown at once: the period, a chart view, a status tab. */
export function Chips<T extends string | number>({ options, value, onChange, label, testID, scroll }: ChipsProps<T>): ReactElement {
  const chips = options.map((o) => {
    const selected = o.value === value;
    return (
      <Pressable
        key={String(o.value)}
        accessibilityRole="radio"
        accessibilityState={{ selected, checked: selected }}
        testID={`${testID}-${o.value}`}
        onPress={() => onChange(o.value)}
        className={cn(
          'min-h-11 justify-center rounded-full border px-4',
          selected ? 'border-primary bg-primary' : 'border-border bg-background active:bg-accent',
        )}
      >
        <Text className={cn('text-sm font-medium', selected ? 'text-primary-foreground' : 'text-foreground')}>{o.label}</Text>
      </Pressable>
    );
  });
  return scroll ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      contentContainerClassName="gap-2 px-4"
      className="grow-0"
    >
      {chips}
    </ScrollView>
  ) : (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-2">
      {chips}
    </View>
  );
}
