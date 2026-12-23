// react-native-reusables `RadioGroup` (vendored, MOB-06) over `@rn-primitives/radio-group`.
import * as RadioGroupPrimitive from '@rn-primitives/radio-group';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export function RadioGroup({
  className,
  ...props
}: RadioGroupPrimitive.RootProps & { className?: string }): ReactElement {
  return <RadioGroupPrimitive.Root className={cn('gap-1', className)} {...props} />;
}

/** The round control; the row around it (label, touch target) belongs to the caller. */
export function RadioGroupItem({
  className,
  ...props
}: RadioGroupPrimitive.ItemProps & { className?: string }): ReactElement {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        'aspect-square h-5 w-5 items-center justify-center rounded-full border border-input bg-background',
        props.disabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="h-2.5 w-2.5 rounded-full bg-primary" />
    </RadioGroupPrimitive.Item>
  );
}

/**
 * A whole row as the radio (SofiApp addition): the control plus its label in one 44 pt touch target
 * and one accessible element, as option lists on a phone need.
 */
export function RadioGroupOption({
  label,
  description,
  className,
  ...props
}: RadioGroupPrimitive.ItemProps & { label: string; description?: string; className?: string }): ReactElement {
  return (
    <RadioGroupPrimitive.Item
      accessibilityLabel={description ? `${label}, ${description}` : label}
      className={cn('min-h-11 flex-row items-center gap-3 rounded-md px-2 py-2 active:bg-accent', className)}
      {...props}
    >
      <View className="h-5 w-5 items-center justify-center rounded-full border border-input bg-background">
        <RadioGroupPrimitive.Indicator className="h-2.5 w-2.5 rounded-full bg-primary" />
      </View>
      <View className="flex-1">
        <Text>{label}</Text>
        {description ? <Text className="text-sm text-muted-foreground">{description}</Text> : null}
      </View>
    </RadioGroupPrimitive.Item>
  );
}
