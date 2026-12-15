import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

export interface HBarSeries {
  value: number;
  color: string;
}

export interface HBarRow {
  key: string;
  label: string;
  /** One bar, or two side by side (atendidas y ventas) on the same scale. */
  series: HBarSeries[];
  /** The values as text, at the end of the row: «140 (36,8 %)», never two numbers split by «·». */
  valueLabel: string;
  /** The sentence for the screen reader. */
  a11y: string;
  muted?: boolean;
  /** A note under the name («Ya no está en tu base de conocimiento»). */
  note?: string;
}

/**
 * Horizontal bars drawn with views (MOB-17): long names fit on their own line, the order is the
 * information, and every row already says its value in text. One scale for every row (`max`).
 */
export function HBars({ rows, max }: { rows: readonly HBarRow[]; max?: number }): ReactElement {
  const top = max ?? Math.max(1, ...rows.flatMap((r) => r.series.map((s) => s.value)));
  return (
    <View className="gap-3">
      {rows.map((r) => (
        <View key={r.key} accessible accessibilityLabel={r.a11y} className="gap-1">
          <View className="flex-row items-baseline gap-2">
            <Text className={r.muted ? 'flex-1 text-sm text-muted-foreground' : 'flex-1 text-sm'} numberOfLines={2}>
              {r.label}
            </Text>
            <Text className="text-sm font-medium" style={{ fontVariant: ['tabular-nums'] }}>
              {r.valueLabel}
            </Text>
          </View>
          {r.note ? <Text className="text-xs text-muted-foreground">{r.note}</Text> : null}
          {/* 2px gap between paired bars, rounded data ends anchored to the start. */}
          <View className="gap-0.5">
            {r.series.map((s, i) => (
              <View key={i} className="h-2.5 overflow-hidden rounded-r-md">
                <View
                  className="h-full rounded-r-md"
                  style={{ width: `${Math.max(s.value > 0 ? 1 : 0, (s.value / top) * 100)}%`, backgroundColor: s.color }}
                />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The legend of a chart with two or more series: identity is never color alone. */
export function Legend({ items }: { items: readonly { label: string; color: string }[] }): ReactElement {
  return (
    <View className="flex-row flex-wrap gap-x-4 gap-y-1" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {items.map((i) => (
        <View key={i.label} className="flex-row items-center gap-1.5">
          <View className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: i.color }} />
          <Text className="text-xs text-muted-foreground">{i.label}</Text>
        </View>
      ))}
    </View>
  );
}
