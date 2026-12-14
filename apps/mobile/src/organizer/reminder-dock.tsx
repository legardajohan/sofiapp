import { manageableFromOrganizer, pendingClientName, reminderMoment, remindersCountLabel } from '@sofiapp/core';
import { useRouter } from 'expo-router';
import { BellRing, ChevronDown } from 'lucide-react-native';
import { useEffect, useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useOrganizerFilters } from './filters.store';
import { organizerHooks, useRemindersOn } from './hooks';
import { useManagePending } from './manage.store';

const ENTER_MS = 240;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** Clears the tab bar (49 pt) plus a gap, so the dock never hides a tab. */
const ABOVE_TABS = 60;

/**
 * The in-app reminder (MOB-13 D8), the mobile twin of the web's `RecordatoriosStack`. Mounted once
 * in the `(app)` layout. The truth is `GET /organizador/activos`, asked every minute while the app
 * is in front; the socket only brings it sooner. It shows the first one with «Cerrar» and
 * «Posponer» and counts the rest. It can be minimized to a pill, never dismissed: a reminder only
 * leaves by handling it.
 */
export function ReminderDock(): ReactElement | null {
  const on = useRemindersOn();
  const active = organizerHooks.useActive({ enabled: on });
  const openManage = useManagePending((s) => s.open);
  const sheetOpen = useManagePending((s) => s.action !== null);
  const setView = useOrganizerFilters((s) => s.setView);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const [minimized, setMinimized] = useState(false);
  const progress = useSharedValue(0);

  const total = active.data?.total ?? 0;
  const first = active.data?.items[0];
  const visible = on && total > 0 && first !== undefined && !sheetOpen;

  useEffect(() => {
    progress.value = visible ? withTiming(1, { duration: ENTER_MS, easing: EASE_OUT }) : 0;
  }, [visible, minimized, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * 16 }],
  }));

  if (!visible) return null;

  const label = remindersCountLabel(total);
  const bottom = insets.bottom + ABOVE_TABS;

  if (minimized) {
    return (
      <View pointerEvents="box-none" className="absolute inset-x-0 z-40 items-end px-4" style={{ bottom }}>
        <Animated.View style={style}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}. Mostrar`}
            testID="reminder-pill"
            onPress={() => setMinimized(false)}
            className="min-h-11 flex-row items-center gap-2 rounded-full border border-destructive/30 bg-card px-4"
            style={{ boxShadow: '0 4px 12px rgba(0,0,0,0.12)' }}
          >
            <BellRing size={18} color={colors.destructive} />
            <Text className="text-sm font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
              {total}
            </Text>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  const client = pendingClientName(first.cliente);
  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 z-40 px-3" style={{ bottom }}>
      <Animated.View
        style={[style, { boxShadow: '0 6px 20px rgba(0,0,0,0.14)', borderCurve: 'continuous' }]}
        className="gap-3 rounded-2xl border border-border bg-card p-4"
        accessibilityLiveRegion="polite"
        testID="reminder-dock"
      >
        <View className="flex-row items-center gap-2">
          <BellRing size={18} color={colors.destructive} />
          <Text className="flex-1 text-sm font-semibold">{label}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Minimizar recordatorios"
            testID="reminder-minimize"
            onPress={() => setMinimized(true)}
            className="-my-2 -mr-2 h-11 w-11 items-center justify-center rounded-full active:bg-accent"
          >
            <ChevronDown size={20} color={colors.mutedForeground} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${client}. ${first.descripcion}. ${reminderMoment(first.recordatorioAt)}`}
          accessibilityHint="Abre el pendiente"
          onPress={() => router.push(`/organizer/${first.id}`)}
          className="gap-0.5 rounded-lg active:bg-accent"
        >
          <Text className="text-base font-semibold" numberOfLines={1}>
            {client}
          </Text>
          <Text className="text-sm" numberOfLines={2}>
            {first.descripcion}
          </Text>
          <Text className="text-xs font-medium text-destructive">{reminderMoment(first.recordatorioAt)}</Text>
        </Pressable>
        <View className="flex-row gap-2">
          <Button className="flex-1" testID="reminder-close" onPress={() => openManage('close', manageableFromOrganizer(first))}>
            <Text>Cerrar</Text>
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            testID="reminder-postpone"
            onPress={() => openManage('postpone', manageableFromOrganizer(first))}
          >
            <Text>Posponer</Text>
          </Button>
        </View>
        {total > 1 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setView('vencido');
              router.navigate('/organizer');
            }}
            className="min-h-11 items-center justify-center"
          >
            <Text className="text-sm text-primary">Ver los {total} en el Organizador</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
