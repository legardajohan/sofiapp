import { useEffect, type ReactElement } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { BrandLockup } from '@/brand/brand-lockup';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { bootstrap } from '@/session/session-actions';
import { useSessionStore } from '@/session/session.store';

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const TRACK_WIDTH = 132;
const BAR_WIDTH = TRACK_WIDTH / 2;

/** While the session is restored, or when it could not be (criterion 2: the session is kept). */
export function StartupScreen(): ReactElement {
  const offline = useSessionStore((s) => s.status === 'offline');

  if (!offline) return <BootSplash />;

  return (
    <Screen className="justify-between py-10">
      <View className="flex-1 justify-center gap-8">
        <BrandLockup width={160} />
        <View className="gap-3">
          <Text accessibilityRole="header" className="text-2xl font-semibold">
            No pudimos conectar con SofiApp
          </Text>
          <Text className="text-lg text-muted-foreground">Revisa tu conexión a internet e inténtalo de nuevo.</Text>
        </View>
      </View>
      <Button size="lg" onPress={() => void bootstrap()}>
        <Text>Reintentar</Text>
      </Button>
    </Screen>
  );
}

/** Mobile port of the web's SofiAppWelcomeLoader: the lockup comes in, then the tagline and the bar. */
function BootSplash(): ReactElement {
  const reduceMotion = useReducedMotion();
  const logoIn = useSharedValue(reduceMotion ? 1 : 0);
  const restIn = useSharedValue(reduceMotion ? 1 : 0);
  const bar = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    logoIn.value = withTiming(1, { duration: 500, easing: EASE_OUT });
    restIn.value = withDelay(500, withTiming(1, { duration: 400, easing: EASE_OUT }));
    bar.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.linear }), -1);
  }, [reduceMotion, logoIn, restIn, bar]);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoIn.value,
    transform: [{ translateY: 14 * (1 - logoIn.value) }, { scale: 0.94 + 0.06 * logoIn.value }],
  }));
  const restStyle = useAnimatedStyle(() => ({ opacity: restIn.value }));
  // sofiaWelcome-progressSlide: from -110 % to 220 % of the bar's own width.
  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: BAR_WIDTH * (-1.1 + 3.3 * bar.value) }],
  }));

  return (
    <Screen className="items-center justify-center gap-7">
      <Animated.View style={logoStyle}>
        <BrandLockup width={240} />
      </Animated.View>
      <Animated.View style={restStyle} className="items-center gap-7">
        <Text className="text-center text-sm font-medium text-muted-foreground">Preparando tu entorno…</Text>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Cargando"
          className="h-[3px] overflow-hidden rounded-sm bg-muted"
          style={{ width: TRACK_WIDTH }}
        >
          {reduceMotion ? (
            <View className="h-full rounded-sm bg-primary" style={{ width: TRACK_WIDTH * 0.62 }} />
          ) : (
            <Animated.View className="h-full rounded-sm bg-primary" style={[{ width: BAR_WIDTH }, barStyle]} />
          )}
        </View>
      </Animated.View>
    </Screen>
  );
}
