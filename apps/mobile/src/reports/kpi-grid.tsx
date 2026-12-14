import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export interface Kpi {
  label: string;
  value: string;
  detail?: string;
  /** The answer to the story: it goes first and stands out. */
  accent?: boolean;
}

/** The figures of the period, two per row; the accented one takes a whole row. */
export function KpiGrid({ items }: { items: readonly Kpi[] }): ReactElement {
  return (
    <View className="flex-row flex-wrap gap-2 px-4">
      {items.map((kpi) => (
        <View
          key={kpi.label}
          accessible
          accessibilityLabel={`${kpi.label}: ${kpi.value}${kpi.detail ? `. ${kpi.detail}` : ''}`}
          className={cn(
            'gap-1 rounded-xl border p-3',
            kpi.accent ? 'w-full border-primary/30 bg-primary/5' : 'min-w-[46%] flex-1 basis-[46%] border-border bg-card',
          )}
        >
          <Text className="text-xs text-muted-foreground">{kpi.label}</Text>
          <Text
            className={cn('font-semibold', kpi.accent ? 'text-2xl text-primary' : 'text-xl')}
            style={{ fontVariant: ['tabular-nums'] }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {kpi.value}
          </Text>
          {kpi.detail ? <Text className="text-xs text-muted-foreground">{kpi.detail}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** A report block: title, what it shows, optional controls, and its content. */
export function ReportSection({
  title,
  description,
  controls,
  children,
}: {
  title: string;
  description?: string;
  controls?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <View className="mx-4 gap-3 rounded-xl border border-border bg-card p-4">
      <View className="gap-0.5">
        <Text accessibilityRole="header" className="text-base font-semibold">
          {title}
        </Text>
        {description ? <Text className="text-xs text-muted-foreground">{description}</Text> : null}
      </View>
      {controls}
      {children}
    </View>
  );
}

/** What a block says when the period has nothing for it. */
export function SectionEmpty({ children }: { children: string }): ReactElement {
  return <Text className="py-6 text-center text-sm text-muted-foreground">{children}</Text>;
}
