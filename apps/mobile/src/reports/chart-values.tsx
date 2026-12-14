import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

export interface ChartValue {
  key: string;
  label: string;
  value: string;
  /** The series color, when the row names one (the swatch carries identity; the text stays in text ink). */
  color?: string;
  /** Muted rows: «Otros», «Resto». */
  muted?: boolean;
}

/**
 * The values of a chart as text (MOB-17 D9): what the screen reader reads, and what anyone can check
 * when two bars look alike. Every row says label and value in one sentence.
 */
export function ChartValues({ title, rows }: { title?: string; rows: readonly ChartValue[] }): ReactElement {
  return (
    <View className="gap-0.5">
      {title ? <Text className="pb-1 text-xs font-medium text-muted-foreground">{title}</Text> : null}
      {rows.map((r) => (
        <View
          key={r.key}
          accessible
          accessibilityLabel={`${r.label}: ${r.value}`}
          className="min-h-8 flex-row items-center gap-2 border-t border-border"
        >
          {r.color ? <View className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: r.color }} /> : null}
          <Text className={r.muted ? 'flex-1 text-sm text-muted-foreground' : 'flex-1 text-sm'} numberOfLines={2}>
            {r.label}
          </Text>
          <Text className="text-sm font-medium" style={{ fontVariant: ['tabular-nums'] }}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A chart drawn for the eye only: its values are listed as text right after it. */
export function ChartFrame({ children, testID }: { children: ReactNode; testID?: string }): ReactElement {
  return (
    <View testID={testID} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden className="overflow-hidden">
      {children}
    </View>
  );
}
