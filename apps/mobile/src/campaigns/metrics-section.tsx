import { formatCount, formatRate, isBeforeMeasurement } from '@sofiapp/core';
import type { CampaignDetailDTO, CampaignMetricsDTO } from '@sofiapp/shared/campaigns';
import { BarChart3 } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Section } from '@/contacts/section';
import { useThemeColors } from '@/theme/use-theme-colors';

interface Row {
  label: string;
  value: number;
  /** The rate that explains it, and what it is over. */
  rate?: { value: number | null; of: string };
}

function rowsOf(m: CampaignMetricsDTO): Row[] {
  return [
    { label: 'Enviados', value: m.enviados },
    { label: 'Entregados', value: m.entregados, rate: { value: m.tasas.entrega, of: 'de los enviados' } },
    { label: 'Leídos', value: m.leidos, rate: { value: m.tasas.apertura, of: 'de los entregados' } },
    { label: 'Respondidos', value: m.respondidos, rate: { value: m.tasas.respuesta, of: 'de los entregados' } },
    { label: 'Fallidos', value: m.fallidos },
  ];
}

/**
 * Results of a campaign (HU-MARK-04): five counts, each with the rate that makes it readable. Reads are
 * a minimum: people who turned off read receipts do not count.
 */
export function MetricsSection({
  campaign,
  metrics,
  loading,
  failed,
}: {
  campaign: CampaignDetailDTO;
  metrics: CampaignMetricsDTO | undefined;
  loading: boolean;
  failed: boolean;
}): ReactElement {
  const colors = useThemeColors();
  let body: ReactElement;
  if (loading) {
    body = <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando métricas" />;
  } else if (failed || !metrics) {
    body = <Text className="text-sm text-muted-foreground">No se pudieron cargar las métricas.</Text>;
  } else {
    body = (
      <View className="gap-1">
        {rowsOf(metrics).map((row) => (
          <View
            key={row.label}
            accessible
            accessibilityLabel={`${row.label}: ${formatCount(row.value)}${row.rate ? `, ${formatRate(row.rate.value)} ${row.rate.of}` : ''}`}
            className="min-h-11 flex-row items-center gap-3"
          >
            <Text className="flex-1 text-sm text-muted-foreground">{row.label}</Text>
            <Text className="text-base font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
              {formatCount(row.value)}
            </Text>
            <Text className="w-16 text-right text-xs text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
              {row.rate ? formatRate(row.rate.value) : ''}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <Section icon={<BarChart3 size={18} color={colors.mutedForeground} />} title="Métricas">
      {isBeforeMeasurement(campaign) ? (
        <Text className="text-xs text-muted-foreground">
          Esta campaña salió antes de que se midieran lecturas y respuestas: esas cifras pueden estar en cero.
        </Text>
      ) : null}
      {body}
    </Section>
  );
}
