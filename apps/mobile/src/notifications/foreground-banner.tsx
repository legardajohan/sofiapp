import { useRouter } from 'expo-router';
import { Bell, X } from 'lucide-react-native';
import { useEffect, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useForeground } from './foreground.store';
import { hrefForTarget } from './push-routing';

// MOB-08 D5: a push received with the app open. One card under the status bar: tap opens what the
// push is about, the cross or 5 s hide it. Enters from above (where system banners come from),
// so it reads as a notification; with «reducir movimiento» it only fades.

export const BANNER_VISIBLE_MS = 5000;
const ENTER_MS = 240;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function ForegroundBanner(): ReactElement | null {
  const banner = useForeground((s) => s.banner);
  const hide = useForeground((s) => s.hide);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!banner) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: ENTER_MS, easing: EASE_OUT });
    const timer = setTimeout(hide, BANNER_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [banner, hide, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * -24 }],
  }));

  if (!banner) return null;

  const open = (): void => {
    hide();
    if (banner.target.kind === 'conversation') router.push(hrefForTarget(banner.target));
    else router.navigate('/');
  };

  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 top-0 z-50 px-3" style={{ paddingTop: insets.top + 8 }}>
      <Animated.View
        key={banner.key}
        style={style}
        className="flex-row items-center rounded-xl border border-border bg-card shadow-sm"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${banner.text}. Abrir`}
          accessibilityLiveRegion="polite"
          onPress={open}
          className="min-h-14 flex-1 flex-row items-center gap-3 py-3 pl-4 active:opacity-70"
        >
          <View className="h-9 w-9 items-center justify-center rounded-full bg-muted">
            <Bell size={18} color={colors.primary} accessibilityElementsHidden importantForAccessibility="no" />
          </View>
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-card-foreground">{banner.text}</Text>
            <Text className="text-sm text-muted-foreground">Toca para abrir</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar aviso"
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
