import { Tabs } from 'expo-router';
import { CalendarCheck, Contact, Menu, MessagesSquare, type LucideIcon } from 'lucide-react-native';
import type { ReactElement } from 'react';
import type { ColorValue } from 'react-native';
import { organizerHooks, useRemindersOn } from '@/organizer/hooks';
import { useThemeColors } from '@/theme/use-theme-colors';

function tabIcon(Icon: LucideIcon) {
  // Named for React DevTools; the tab bar passes the color and size of each state.
  return function TabIcon({ color, size }: { color: ColorValue; size: number }): ReactElement {
    return <Icon color={typeof color === 'string' ? color : undefined} size={size} />;
  };
}

/**
 * MOB-10 D1: JavaScript tabs (not native ones), so the bar uses lucide and the brand tokens and looks
 * the same on iOS and Android. Every other screen pushes above the tabs from the `(app)` stack.
 */
export default function TabsLayout(): ReactElement {
  const colors = useThemeColors();
  // MOB-13: the reminders that fell due and are not handled yet, on the Organizer tab.
  const remindersOn = useRemindersOn();
  const active = organizerHooks.useActive({ enabled: remindersOn });
  const due = remindersOn ? (active.data?.total ?? 0) : 0;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Bandeja', tabBarIcon: tabIcon(MessagesSquare) }} />
      <Tabs.Screen name="leads" options={{ title: 'Leads', tabBarIcon: tabIcon(Contact) }} />
      <Tabs.Screen
        name="organizer"
        options={{
          title: 'Organizador',
          tabBarIcon: tabIcon(CalendarCheck),
          tabBarBadge: due > 0 ? (due > 99 ? '99+' : due) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.destructive, color: colors.destructiveForeground },
          tabBarAccessibilityLabel: due > 0 ? `Organizador, ${due} recordatorios pendientes` : 'Organizador',
        }}
      />
      <Tabs.Screen name="more" options={{ title: 'Más', tabBarIcon: tabIcon(Menu) }} />
    </Tabs>
  );
}
