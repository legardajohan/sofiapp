import { Check } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { StageDot } from './lead-ui';

export interface Choice {
  key: string;
  label: string;
  /** The company's color for the option (stage, traffic light): data, shown as a dot. */
  color?: string;
  hint?: string;
}

/**
 * Pick one option from a catalog (stage, traffic light, «Mover a…»): the current one is checked and
 * choosing it again just closes. Shared by the detail and the board (MOB-14 D8, D10).
 */
export function ChoiceSheet({
  open,
  onClose,
  title,
  description,
  choices,
  current,
  onSelect,
  loading,
  pending,
  testIDPrefix,
}: {
  open: boolean;
  onClose(): void;
  title: string;
  description?: string;
  choices: readonly Choice[];
  current: string | null;
  onSelect(key: string): void;
  loading?: boolean;
  pending?: boolean;
  testIDPrefix: string;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <Sheet open={open} onClose={onClose} title={title} description={description}>
      {loading ? (
        <ActivityIndicator className="py-6" color={colors.mutedForeground} accessibilityLabel="Cargando opciones" />
      ) : (
        <View accessibilityRole="radiogroup">
          {choices.map((choice) => {
            const on = choice.key === current;
            return (
              <Pressable
                key={choice.key}
                testID={`${testIDPrefix}-${choice.key}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: pending }}
                accessibilityLabel={choice.hint ? `${choice.label}, ${choice.hint}` : choice.label}
                disabled={pending}
                onPress={() => (on ? onClose() : onSelect(choice.key))}
                className="min-h-12 flex-row items-center gap-3 rounded-xl px-2 active:bg-accent"
              >
                {choice.color !== undefined ? <StageDot color={choice.color} size={12} /> : <View className="w-3" />}
                <View className="flex-1 py-2">
                  <Text className={on ? 'text-base font-semibold' : 'text-base'}>{choice.label}</Text>
                  {choice.hint ? <Text className="text-sm text-muted-foreground">{choice.hint}</Text> : null}
                </View>
                {on ? <Check size={20} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      )}
      {pending ? <ActivityIndicator className="py-2" color={colors.mutedForeground} accessibilityLabel="Guardando" /> : null}
    </Sheet>
  );
}
