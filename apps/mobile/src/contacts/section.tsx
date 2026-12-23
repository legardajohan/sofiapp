import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';

/** A block of the contact card: an icon, a title, an optional trailing note, and its content. */
export function Section({
  icon,
  title,
  trailing,
  children,
}: {
  icon?: ReactNode;
  title: string;
  trailing?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center gap-2">
        {icon}
        <Text accessibilityRole="header" className="flex-1 text-sm font-semibold">
          {title}
        </Text>
        {trailing}
      </View>
      {children}
    </Card>
  );
}

/** A label and its value, side by side. Long values wrap under their own column. */
export function Field({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <View className="min-h-7 flex-row items-start gap-3">
      <Text className="w-28 pt-0.5 text-sm text-muted-foreground">{label}</Text>
      <View className="flex-1 pt-0.5">{children}</View>
    </View>
  );
}
