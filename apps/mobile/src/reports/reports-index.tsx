import { useRouter, type Href } from 'expo-router';
import { ChevronRight, Clock, Headset, Package, Users, type LucideIcon } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { StateMessage } from '@/components/list-states';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { NO_ACCESS, useCanSeeReports } from './hooks';

interface Entry {
  href: Href;
  title: string;
  description: string;
  icon: LucideIcon;
  testID: string;
}

const ENTRIES: readonly Entry[] = [
  {
    href: '/reports/advisors',
    title: 'Productividad',
    description: 'Atendidas, ventas, tiempo activo y detalle por persona',
    icon: Users,
    testID: 'report-advisors',
  },
  {
    href: '/reports/handoff-rate',
    title: 'Escalamiento',
    description: 'Cuánto de lo que atiende Sofi pasa a un asesor, y por qué',
    icon: Headset,
    testID: 'report-handoff',
  },
  {
    href: '/reports/top-products',
    title: 'Productos más consultados',
    description: 'Qué productos preguntan más tus clientes',
    icon: Package,
    testID: 'report-products',
  },
  {
    href: '/reports/peak-hours',
    title: 'Horas pico',
    description: 'A qué hora y qué días te escriben más',
    icon: Clock,
    testID: 'report-peak-hours',
  },
];

/** The four reports (MOB-17 D4); each opens with the same period, kept between them. */
export function ReportsIndex(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  if (!useCanSeeReports()) return <StateMessage {...NO_ACCESS} />;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerClassName="gap-2 p-4">
      {ENTRIES.map((e) => {
        const Icon = e.icon;
        return (
          <Pressable
            key={e.testID}
            accessibilityRole="button"
            accessibilityLabel={`${e.title}. ${e.description}`}
            testID={e.testID}
            onPress={() => router.push(e.href)}
            className="min-h-[72px] flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:bg-accent"
            style={{ borderCurve: 'continuous' }}
          >
            <View className="h-10 w-10 items-center justify-center rounded-full bg-primary/10">
              <Icon size={20} color={colors.primary} />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-base font-semibold">{e.title}</Text>
              <Text className="text-sm text-muted-foreground">{e.description}</Text>
            </View>
            <ChevronRight size={18} color={colors.mutedForeground} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
