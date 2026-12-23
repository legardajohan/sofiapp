import { Check } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { StageDot } from '@/leads/lead-ui';
import { useThemeColors } from '@/theme/use-theme-colors';

/**
 * A radio list of colored options that stays inside its sheet (the «Mover a…» of MOB-14 closes on
 * choose; here the choice is confirmed by a button, so it only marks).
 */
export function ChoiceRows({
  label,
  choices,
  value,
  onChange,
  disabled,
  testIDPrefix,
}: {
  label: string;
  choices: readonly { key: string; label: string; color: string }[];
  value: string | null;
  onChange(key: string): void;
  disabled?: boolean;
  testIDPrefix: string;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {choices.map((choice) => {
        const on = choice.key === value;
        return (
          <Pressable
            key={choice.key}
            testID={`${testIDPrefix}-${choice.key}`}
            accessibilityRole="radio"
            accessibilityLabel={choice.label}
            accessibilityState={{ checked: on, disabled }}
            disabled={disabled}
            onPress={() => onChange(choice.key)}
            className={`min-h-12 flex-row items-center gap-3 rounded-xl px-2 active:bg-accent ${on ? 'bg-accent' : ''}`}
          >
            <StageDot color={choice.color} size={12} />
            <Text className={`flex-1 py-2 text-base ${on ? 'font-semibold' : ''}`}>{choice.label}</Text>
            {on ? <Check size={20} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
