import { WifiOff } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useIsOnline } from '@/lib/online-manager';
import { useThemeColors } from '@/theme/use-theme-colors';

/**
 * Fixed notice while there is no network (MOB-06 D8). The screen keeps the cached data underneath;
 * nothing to tap: everything resumes on its own when the network comes back.
 */
export function OfflineBanner(): ReactElement | null {
  const online = useIsOnline();
  const colors = useThemeColors();
  if (online) return null;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-3 border-b border-border bg-warning-subtle px-6 py-2.5"
    >
      <WifiOff size={18} color={colors.warning} accessibilityElementsHidden importantForAccessibility="no" />
      <View className="flex-1">
        <Text className="text-sm font-semibold text-warning">Sin conexión</Text>
        <Text className="text-sm text-foreground">Ves lo último que cargó. Se actualiza solo al volver la red.</Text>
      </View>
    </View>
  );
}
