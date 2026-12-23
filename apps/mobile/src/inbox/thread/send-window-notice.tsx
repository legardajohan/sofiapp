import { deviceTimeZone, formatReopening } from '@sofiapp/core';
import { Clock } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

/**
 * The company does not send at this hour (HU-CONF-01, MOB-11 D8). Neutral: being outside the hours
 * is a company rule, not an error to fix. Same sentence as the web's banner (`@sofiapp/core`).
 */
export function SendWindowNotice({ opening, timeZone }: { opening: string | null; timeZone: string | undefined }): ReactElement {
  const colors = useThemeColors();
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" className="flex-row items-start gap-2 border-t border-border bg-muted px-4 py-2.5">
      <Clock size={16} color={colors.secondaryForeground} style={{ marginTop: 2 }} />
      <Text className="flex-1 text-sm text-secondary-foreground">
        Fuera del horario de envío de tu empresa. {formatReopening(opening, timeZone ?? deviceTimeZone())}
      </Text>
    </View>
  );
}
