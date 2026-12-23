// react-native-reusables `Card` (vendored, MOB-04).
import type { ReactElement } from 'react';
import { View, type ViewProps } from 'react-native';
import { Text, TextClassContext, type AppTextProps } from '@/components/ui/text';
import { cn } from '@/lib/utils';

interface ClassProps extends ViewProps {
  className?: string;
}

export function Card({ className, ...props }: ClassProps): ReactElement {
  return (
    <TextClassContext.Provider value="text-card-foreground">
      <View className={cn('gap-5 rounded-lg border border-border bg-card p-5', className)} {...props} />
    </TextClassContext.Provider>
  );
}

export function CardHeader({ className, ...props }: ClassProps): ReactElement {
  return <View className={cn('gap-1.5', className)} {...props} />;
}

export function CardTitle({ className, ...props }: AppTextProps): ReactElement {
  return <Text accessibilityRole="header" className={cn('text-xl font-semibold', className)} {...props} />;
}

export function CardDescription({ className, ...props }: AppTextProps): ReactElement {
  return <Text className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export function CardContent({ className, ...props }: ClassProps): ReactElement {
  return <View className={cn('gap-3', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ClassProps): ReactElement {
  return <View className={cn('flex-row items-center', className)} {...props} />;
}
