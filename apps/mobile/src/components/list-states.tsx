import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

/** Placeholder rows while the first page loads: the same shape as what replaces them. */
export function SkeletonRows({ count = 7, label }: { count?: number; label: string }): ReactElement {
  return (
    <View accessibilityLabel={label} accessibilityState={{ busy: true }} className="gap-1 pt-2">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className="min-h-[72px] flex-row items-center gap-3 px-6 py-3">
          <View className="h-11 w-11 rounded-full bg-muted" />
          <View className="flex-1 gap-2">
            <View className="h-3.5 w-1/2 rounded bg-muted" />
            <View className="h-3 w-3/4 rounded bg-muted" />
          </View>
        </View>
      ))}
    </View>
  );
}

interface StateMessageProps {
  title: string;
  description?: string;
  action?: { label: string; onPress(): void };
}

/** Empty or error state: what happened and, when there is one, the way out. */
export function StateMessage({ title, description, action }: StateMessageProps): ReactElement {
  return (
    <View className="flex-1 items-center justify-center gap-2 px-8 py-16">
      <Text accessibilityRole="header" className="text-center text-lg font-semibold">
        {title}
      </Text>
      {description ? <Text className="text-center text-muted-foreground">{description}</Text> : null}
      {action ? (
        <Button variant="outline" className="mt-3" onPress={action.onPress}>
          <Text>{action.label}</Text>
        </Button>
      ) : null}
    </View>
  );
}
