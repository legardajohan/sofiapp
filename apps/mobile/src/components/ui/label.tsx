// react-native-reusables `Label` (vendored, MOB-05). Pair it with the input through `nativeID` and
// the input's `accessibilityLabelledBy`.
import type { ReactElement } from 'react';
import { Text, type AppTextProps } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export function Label({ className, ...props }: AppTextProps): ReactElement {
  return <Text className={cn('text-sm font-medium text-foreground', className)} {...props} />;
}
