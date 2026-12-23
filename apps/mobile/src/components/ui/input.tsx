// react-native-reusables `Input` (vendored, MOB-05). 44 pt minimum height (CLAUDE.md §2.4); the
// placeholder takes its color from the tokens because `TextInput` does not accept a class for it.
import type { ReactElement } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

export interface InputProps extends TextInputProps {
  className?: string;
  invalid?: boolean;
}

export function Input({ className, invalid, editable, ...props }: InputProps): ReactElement {
  const colors = useThemeColors();
  return (
    <TextInput
      editable={editable}
      placeholderTextColor={colors.mutedForeground}
      className={cn(
        'min-h-12 rounded-md border border-input bg-background px-3 text-base text-foreground',
        invalid && 'border-destructive',
        editable === false && 'opacity-50',
        className,
      )}
      {...props}
    />
  );
}
