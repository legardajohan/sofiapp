// react-native-reusables `AlertDialog` (vendored, MOB-05) over `@rn-primitives/alert-dialog`. Renders
// in the `PortalHost` of the root layout.
import * as AlertDialogPrimitive from '@rn-primitives/alert-dialog';
import type { ReactElement } from 'react';
import { View, type ViewProps } from 'react-native';
import { buttonTextVariants, buttonVariants } from '@/components/ui/button';
import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

export function AlertDialogContent({
  className,
  ...props
}: AlertDialogPrimitive.ContentProps & { className?: string }): ReactElement {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay className="absolute inset-0 items-center justify-center bg-black/60 p-6">
        <AlertDialogPrimitive.Content
          className={cn('w-full max-w-md gap-4 rounded-lg border border-border bg-background p-6', className)}
          {...props}
        />
      </AlertDialogPrimitive.Overlay>
    </AlertDialogPrimitive.Portal>
  );
}

export function AlertDialogHeader({ className, ...props }: ViewProps & { className?: string }): ReactElement {
  return <View className={cn('gap-2', className)} {...props} />;
}

export function AlertDialogFooter({ className, ...props }: ViewProps & { className?: string }): ReactElement {
  return <View className={cn('gap-2', className)} {...props} />;
}

export function AlertDialogTitle({
  className,
  ...props
}: AlertDialogPrimitive.TitleProps & { className?: string }): ReactElement {
  return <AlertDialogPrimitive.Title className={cn('text-lg font-semibold text-foreground', className)} {...props} />;
}

export function AlertDialogDescription({
  className,
  ...props
}: AlertDialogPrimitive.DescriptionProps & { className?: string }): ReactElement {
  return <AlertDialogPrimitive.Description className={cn('text-base text-muted-foreground', className)} {...props} />;
}

export function AlertDialogAction({
  className,
  variant = 'default',
  ...props
}: AlertDialogPrimitive.ActionProps & { className?: string; variant?: 'default' | 'destructive' }): ReactElement {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <AlertDialogPrimitive.Action className={cn(buttonVariants({ variant }), className)} {...props} />
    </TextClassContext.Provider>
  );
}

export function AlertDialogCancel({
  className,
  ...props
}: AlertDialogPrimitive.CancelProps & { className?: string }): ReactElement {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant: 'outline' })}>
      <AlertDialogPrimitive.Cancel className={cn(buttonVariants({ variant: 'outline' }), className)} {...props} />
    </TextClassContext.Provider>
  );
}
