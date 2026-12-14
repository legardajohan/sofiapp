import { formatCount } from '@sofiapp/core';
import type { DailyPoint } from '@sofiapp/shared/campaigns';
import { CalendarDays } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Section } from '@/contacts/section';
import { useThemeColors } from '@/theme/use-theme-colors';

/** `'2026-10-03'` → «vie, 3 oct», from the local day (never through UTC, which would shift it). */
function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return date.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * What happened each day, each event by its own date (the web's «Actividad diaria»). A list instead
 * of a chart: three numbers a day read better as text on a phone, and every value is there to read.
 */
export function DailyActivity({ series }: { series: DailyPoint[] }): ReactElement {
  const colors = useThemeColors();
  const days = [...series].reverse().filter((p) => p.enviados + p.respondidos + p.convertidos > 0);
  return (
    <Section icon={<CalendarDays size={18} color={colors.mutedForeground} />} title="Actividad diaria">
      {days.length === 0 ? (
        <Text className="text-sm text-muted-foreground">Aún no hay actividad.</Text>
      ) : (
        <View>
          <View className="flex-row gap-2 pb-1" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Text className="flex-1 text-xs text-muted-foreground">Día</Text>
            <Text className="w-16 text-right text-xs text-muted-foreground">Enviados</Text>
            <Text className="w-20 text-right text-xs text-muted-foreground">Respuestas</Text>
            <Text className="w-16 text-right text-xs text-muted-foreground">Ventas</Text>
          </View>
          {days.map((p) => (
            <View
              key={p.dia}
              accessible
              accessibilityLabel={`${dayLabel(p.dia)}: ${p.enviados} enviados, ${p.respondidos} respuestas, ${p.convertidos} ventas`}
              className="min-h-9 flex-row items-center gap-2 border-t border-border"
            >
              <Text className="flex-1 text-sm">{dayLabel(p.dia)}</Text>
              {[p.enviados, p.respondidos, p.convertidos].map((n, i) => (
                <Text
                  key={i}
                  className={i === 1 ? 'w-20 text-right text-sm' : 'w-16 text-right text-sm'}
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {formatCount(n)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}
