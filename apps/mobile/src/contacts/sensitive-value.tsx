import { SENSITIVE_DATA_REASON } from '@sofiapp/core';
import { Lock } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

interface SensitiveValueProps {
  /** As the backend sent it: already masked when the user has no permission. Never masked here. */
  value: string | null;
  hidden: boolean;
  /** What reads when the contact simply has no such data. */
  empty?: string;
}

/**
 * A sensitive contact value in its three states (MOB-12 D6): in clear, hidden by permission (lock,
 * the masked value as it arrived, and the reason for the screen reader), and empty. Without telling
 * them apart the advisor would ask the contact again for an email that is already on file.
 */
export function SensitiveValue({ value, hidden, empty = 'Sin registrar' }: SensitiveValueProps): ReactElement {
  const colors = useThemeColors();

  if (value === null || value === '') {
    return <Text className="text-sm italic text-muted-foreground">{empty}</Text>;
  }
  if (!hidden) {
    return <Text className="text-sm font-medium" selectable>{value}</Text>;
  }
  return (
    <View
      accessible
      accessibilityLabel={`${value}. ${SENSITIVE_DATA_REASON}`}
      className="flex-row items-center gap-1"
    >
      <Lock size={13} color={colors.mutedForeground} />
      <Text className="text-sm text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
    </View>
  );
}
