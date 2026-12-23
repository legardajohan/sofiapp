import type { ReactElement, ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

// MOB-07: a bottom sheet for the conversation actions. react-native-reusables has no sheet, so it is
// the platform `Modal` (native slide, back button closes it) styled with the semantic tokens.

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Fixed bottom row (the primary action), outside the scroll. */
  footer?: ReactNode;
}

export function Sheet({ open, onClose, title, description, children, footer }: SheetProps): ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <View
          accessibilityViewIsModal
          className="max-h-[85%] rounded-t-3xl border-t border-border bg-background"
          style={{ paddingBottom: Math.max(insets.bottom, 12) }}
        >
          <View className="items-center pt-2.5" importantForAccessibility="no-hide-descendants">
            <View className="h-1 w-10 rounded-full bg-border" />
          </View>
          <View className="flex-row items-start gap-2 pb-2 pl-5 pr-2 pt-2">
            <View className="flex-1 pt-2">
              <Text accessibilityRole="header" className="text-lg font-semibold">
                {title}
              </Text>
              {description ? <Text className="mt-0.5 text-sm text-muted-foreground">{description}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={onClose}
              className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
            >
              <X size={22} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pb-3">
            {children}
          </ScrollView>
          {footer ? <View className="border-t border-border px-5 pt-3">{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** One tappable row of a sheet: icon, label and an optional hint, 44 pt or more. */
export function SheetRow({
  icon,
  label,
  hint,
  onPress,
  selected,
  destructive,
  accessibilityLabel,
}: {
  icon?: ReactNode;
  label: string;
  hint?: string;
  onPress: () => void;
  selected?: boolean;
  destructive?: boolean;
  accessibilityLabel?: string;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      className="min-h-12 flex-row items-center gap-3 rounded-xl px-2 active:bg-accent"
    >
      {icon ? <View className="w-6 items-center">{icon}</View> : null}
      <View className="flex-1 py-2">
        <Text className={destructive ? 'text-base text-destructive' : 'text-base'}>{label}</Text>
        {hint ? <Text className="text-sm text-muted-foreground">{hint}</Text> : null}
      </View>
    </Pressable>
  );
}
