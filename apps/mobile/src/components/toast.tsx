import { CircleCheck, X } from 'lucide-react-native';
import { useEffect, type ReactElement } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

// MOB-14 D17: a short confirmation after an action that changes screens (a lead created), so the
// result is not lost in the navigation. One card under the status bar, like the push banner: the
// cross or 4 s hide it. It confirms, it does not navigate, so the card itself is not pressable.

export const TOAST_VISIBLE_MS = 4000;
const ENTER_MS = 240;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export interface ToastMessage {
  /** Changes on every call so the same text twice still restarts the timer. */
  key: number;
  title: string;
  description: string | null;
}

interface ToastState {
  toast: ToastMessage | null;
  show(title: string, description?: string): void;
  hide(): void;
}

let nextKey = 1;

export const useToast = create<ToastState>()((set) => ({
  toast: null,
  show: (title, description) => set({ toast: { key: nextKey++, title, description: description ?? null } }),
  hide: () => set({ toast: null }),
}));

/** Shows a confirmation from anywhere (a mutation's `onSuccess`, outside React too). */
export function showToast(title: string, description?: string): void {
  useToast.getState().show(title, description);
}

export function Toast(): ReactElement | null {
  const toast = useToast((s) => s.toast);
  const hide = useToast((s) => s.hide);
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!toast) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: ENTER_MS, easing: EASE_OUT });
    AccessibilityInfo.announceForAccessibility(
      toast.description ? `${toast.title}. ${toast.description}` : toast.title,
    );
    const timer = setTimeout(hide, TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast, hide, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * -24 }],
  }));

  if (!toast) return null;

  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 top-0 z-40 px-3" style={{ paddingTop: insets.top + 8 }}>
      <Animated.View
        key={toast.key}
        style={style}
        testID="toast"
        className="flex-row items-center rounded-xl border border-border bg-card shadow-sm"
      >
        <View accessibilityLiveRegion="polite" className="min-h-14 flex-1 flex-row items-center gap-3 py-3 pl-4">
          <View className="h-9 w-9 items-center justify-center rounded-full bg-success-subtle">
            <CircleCheck size={18} color={colors.success} accessibilityElementsHidden importantForAccessibility="no" />
          </View>
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-card-foreground">{toast.title}</Text>
            {toast.description ? (
              <Text className="text-sm text-muted-foreground" numberOfLines={2}>
                {toast.description}
              </Text>
            ) : null}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar aviso"
          testID="toast-close"
          onPress={hide}
          hitSlop={4}
          className="h-11 w-11 items-center justify-center active:opacity-60"
        >
          <X size={18} color={colors.mutedForeground} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
