// react-native-reusables `Button` (vendored, MOB-04). 44 pt minimum touch target (CLAUDE.md §2.4).
import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactElement } from 'react';
import { Pressable, type PressableProps } from 'react-native';
import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'min-h-11 flex-row items-center justify-center gap-2 rounded-md px-5 active:opacity-80',
  {
    variants: {
      variant: {
        default: 'bg-primary',
        secondary: 'bg-secondary',
        outline: 'border border-input bg-background active:bg-accent',
        ghost: 'active:bg-accent',
        destructive: 'bg-destructive',
      },
      size: {
        default: 'min-h-11',
        lg: 'min-h-12 px-6',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export const buttonTextVariants = cva('text-base font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      outline: 'text-foreground',
      ghost: 'text-foreground',
      destructive: 'text-destructive-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

export interface ButtonProps extends PressableProps, VariantProps<typeof buttonVariants> {
  className?: string;
}

export function Button({ className, variant, size, disabled, ...props }: ButtonProps): ReactElement {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled ?? false }}
        disabled={disabled}
        className={cn(buttonVariants({ variant, size }), disabled && 'opacity-50', className)}
        {...props}
      />
    </TextClassContext.Provider>
  );
}
