// react-native-reusables `Text` (vendored, MOB-04). Parents such as Button pass their text classes
// down through TextClassContext.
import * as Slot from '@rn-primitives/slot';
import { createContext, useContext, type ReactElement } from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { cn } from '@/lib/utils';

export const TextClassContext = createContext<string | undefined>(undefined);

export interface AppTextProps extends TextProps {
  className?: string;
  asChild?: boolean;
}

export function Text({ className, asChild = false, ...props }: AppTextProps): ReactElement {
  const inherited = useContext(TextClassContext);
  const Component = asChild ? Slot.Text : RNText;
  return <Component className={cn('text-base text-foreground', inherited, className)} {...props} />;
}
