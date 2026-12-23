import type { TrafficLightDTO } from '@sofiapp/shared/leads';
import { WifiOff } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { OFFLINE_ACTION_HINT } from './hooks';

/** The stage color is the company's data, never a design token: it stays a small dot. */
export function StageDot({ color, size = 10 }: { color: string | undefined; size?: number }): ReactElement {
  return (
    <View
      importantForAccessibility="no"
      accessibilityElementsHidden
      className="rounded-full bg-muted-foreground"
      style={{ width: size, height: size, backgroundColor: color }}
    />
  );
}

/** The commercial traffic light: the company's color as a dot, the label in token ink. */
export function TrafficLightBadge({
  trafficLight,
  className,
}: {
  trafficLight: Pick<TrafficLightDTO, 'label' | 'color'> | null;
  className?: string;
}): ReactElement | null {
  if (!trafficLight) return null;
  return (
    <View className={cn('flex-row items-center gap-1.5 rounded-full border border-border px-2 py-0.5', className)}>
      <StageDot color={trafficLight.color} size={8} />
      <Text className="text-xs font-medium text-foreground" numberOfLines={1}>
        {trafficLight.label}
      </Text>
    </View>
  );
}

/** Why an action is disabled while offline, next to it (D12). */
export function OfflineActionHint({ className }: { className?: string }): ReactElement {
  const colors = useThemeColors();
  return (
    <View accessibilityRole="text" className={cn('flex-row items-center gap-2', className)}>
      <WifiOff size={16} color={colors.warning} accessibilityElementsHidden importantForAccessibility="no" />
      <Text className="flex-1 text-sm text-warning">{OFFLINE_ACTION_HINT}</Text>
    </View>
  );
}
