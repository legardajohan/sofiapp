import { ChevronDown } from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import { Pressable } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

interface FilterChipProps {
  /** What the chip shows: the filter's name, or «Estado: Nuevo» once it has a value. */
  label: string;
  /** Whether the filter narrows the list (differs from the default). */
  active: boolean;
  onPress(): void;
  /** Before the label: the tag's color dot, for example. */
  leading?: ReactNode;
  accessibilityLabel: string;
  testID?: string;
}

/**
 * One filter of a list, opening its own picker (MOB-20 D3). Outlined, never filled, so it does not
 * read as the selected option of `Chips`: active is a primary outline and tint, idle the card surface.
 */
export function FilterChip({ label, active, onPress, leading, accessibilityLabel, testID }: FilterChipProps): ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Abre las opciones de este filtro"
      onPress={onPress}
      testID={testID}
      className={cn(
        'min-h-11 max-w-[260px] flex-row items-center gap-1.5 rounded-full border pl-3.5 pr-2.5',
        active ? 'border-primary bg-primary/10 active:bg-primary/20' : 'border-border bg-card active:bg-accent',
      )}
    >
      {leading}
      <Text numberOfLines={1} className={cn('shrink text-sm font-medium', active ? 'text-primary' : 'text-foreground')}>
        {label}
      </Text>
      <ChevronDown size={16} color={active ? colors.primary : colors.mutedForeground} />
    </Pressable>
  );
}
