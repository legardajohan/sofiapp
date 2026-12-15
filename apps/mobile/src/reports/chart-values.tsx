import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

export interface ChartValue {
  key: string;
  label: string;
  /** One value, at the end of the row. Ignored when the list has `columns`: use `cells`. */
  value?: string;
  /** One value per column, in the order of `columns`. */
  cells?: readonly string[];
  /** The series color, when the row names one (the swatch carries identity; the text stays in text ink). */
  color?: string;
  /** Muted rows: «Otros», «Resto». */
  muted?: boolean;
  /** A short mark after the label («Pico»), in the primary hue. */
  badge?: string;
  /** The sentence for the screen reader, when «label: value» does not say what each number is. */
  a11y?: string;
}

interface ChartValuesProps {
  title?: string;
  /**
   * A table instead of label-and-value rows (MOB-20 D4): the first header names the label column,
   * the rest one numeric column each, right-aligned. Two numbers never share a cell.
   */
  columns?: readonly string[];
  rows: readonly ChartValue[];
}

// Fixed width for numeric columns: aligned digits make the column scannable from top to bottom.
const NUMERIC_COLUMN = 'w-[72px] text-right';

/**
 * The values of a chart as text (MOB-17 D9): what the screen reader reads, and what anyone can check
 * when two bars look alike. Every row says label and value(s) in one sentence.
 */
export function ChartValues({ title, columns, rows }: ChartValuesProps): ReactElement {
  const [labelHeader, ...valueHeaders] = columns ?? [];
  const table = columns !== undefined && valueHeaders.length > 0;
  return (
    <View className="gap-0.5">
      {title ? <Text className="pb-1 text-xs font-medium text-muted-foreground">{title}</Text> : null}
      {table ? (
        <View className="min-h-7 flex-row items-end gap-2 pb-1" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text className="flex-1 text-xs font-medium text-muted-foreground">{labelHeader}</Text>
          {valueHeaders.map((h) => (
            <Text key={h} className={`${NUMERIC_COLUMN} text-xs font-medium text-muted-foreground`} numberOfLines={1}>
              {h}
            </Text>
          ))}
        </View>
      ) : null}
      {rows.map((r) => {
        const cells = table ? valueHeaders.map((_, i) => r.cells?.[i] ?? '') : [];
        return (
          <View
            key={r.key}
            accessible
            accessibilityLabel={r.a11y ?? `${r.label}: ${table ? cells.join(', ') : (r.value ?? '')}`}
            className="min-h-9 flex-row items-center gap-2 border-t border-border"
          >
            {r.color ? <View className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: r.color }} /> : null}
            <View className="flex-1 flex-row flex-wrap items-center gap-x-1.5">
              <Text className={r.muted ? 'text-sm text-muted-foreground' : 'text-sm'} numberOfLines={2}>
                {r.label}
              </Text>
              {r.badge ? <Badge>{r.badge}</Badge> : null}
            </View>
            {table ? (
              cells.map((c, i) => (
                <Text key={i} className={`${NUMERIC_COLUMN} text-sm font-medium`} style={{ fontVariant: ['tabular-nums'] }}>
                  {c}
                </Text>
              ))
            ) : (
              <Text className="text-sm font-medium" style={{ fontVariant: ['tabular-nums'] }}>
                {r.value}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

function Badge({ children }: { children: ReactNode }): ReactElement {
  return (
    <View className="rounded-full bg-primary/10 px-2 py-0.5">
      <Text className="text-xs font-medium text-primary">{children}</Text>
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
