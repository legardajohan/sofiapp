// react-native-reusables `Switch` (vendored, MOB-11) over `@rn-primitives/switch`.
import * as SwitchPrimitives from '@rn-primitives/switch';
import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

export function Switch({ className, ...props }: SwitchPrimitives.RootProps & { className?: string }): ReactElement {
  return (
    <SwitchPrimitives.Root
      className={cn(
        'h-6 w-11 shrink-0 flex-row items-center rounded-full border border-transparent px-0.5',
        props.checked ? 'bg-primary' : 'bg-input',
        props.disabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          'h-5 w-5 rounded-full bg-background',
          props.checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </SwitchPrimitives.Root>
  );
}
