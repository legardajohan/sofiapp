import {
  formatInteger,
  formatPercent,
  formatReportRange,
  HANDOFF_REASON_LABEL,
  repeatedHandoffs,
} from '@sofiapp/core';
import type { HandoffRateDTO } from '@sofiapp/shared/reports';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { PieChart } from 'react-native-gifted-charts';
import { Text } from '@/components/ui/text';
import { useChartColors } from '../chart-colors';
import { ChartFrame, ChartValues } from '../chart-values';
import { HBars, Legend } from '../hbars';
import { reportsHooks } from '../hooks';
import { KpiGrid, ReportSection, SectionEmpty, type Kpi } from '../kpi-grid';
import { usePeriodRange } from '../period.store';
import { ReportScreen } from '../report-screen';

function kpisOf(rate: HandoffRateDTO): Kpi[] {
  const repeated = repeatedHandoffs(rate);
  return [
    {
      accent: true,
      label: 'Tasa de escalamiento',
      value: formatPercent(rate.tasaEscalamiento),
      detail: 'De las conversaciones con Sofi llegan a un asesor',
    },
    { label: 'Conversaciones con Sofi', value: formatInteger(rate.conversacionesIa), detail: 'Sofi respondió o transfirió en el periodo' },
    { label: 'Resueltas por Sofi', value: formatInteger(rate.resueltasPorIa), detail: 'Sin transferir a un asesor' },
    {
      label: 'Transferidas a un asesor',
      value: formatInteger(rate.transferidas),
      detail:
        repeated > 0
          ? `${formatInteger(rate.handoffsRegistrados)} transferencias: algunas volvieron a escalar`
          : 'Una por conversación',
    },
  ];
}

function Proportion({ rate }: { rate: HandoffRateDTO }): ReactElement {
  const colors = useChartColors();
  const solved = colors.series[0] as string;
  const handed = colors.series[1] as string;
  const share = (n: number): string => formatPercent(rate.conversacionesIa ? n / rate.conversacionesIa : 0);
  return (
    <ReportSection title="Sofi o un asesor" description="Cómo terminaron las conversaciones que atendió Sofi">
      {rate.conversacionesIa === 0 ? (
        <SectionEmpty>Sofi no atendió conversaciones en este periodo.</SectionEmpty>
      ) : (
        <View className="gap-4">
          <View className="items-center">
            <ChartFrame testID="handoff-donut">
              <PieChart
                donut
                radius={84}
                innerRadius={60}
                // A 2px ring of the card's surface between the two parts.
                strokeWidth={2}
                strokeColor={colors.surface}
                innerCircleColor={colors.surface}
                data={[
                  { value: rate.resueltasPorIa, color: solved },
                  { value: rate.transferidas, color: handed },
                ]}
                centerLabelComponent={() => (
                  <View className="items-center">
                    <Text className="text-2xl font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
                      {formatPercent(rate.tasaEscalamiento)}
                    </Text>
                    <Text className="text-xs text-muted-foreground">escalan</Text>
                  </View>
                )}
              />
            </ChartFrame>
          </View>
          <Legend items={[{ label: 'Resueltas por Sofi', color: solved }, { label: 'Transferidas a un asesor', color: handed }]} />
          <ChartValues
            columns={['Resultado', 'Conv.', '%']}
            rows={[
              { key: 'solved', label: 'Resueltas por Sofi', color: solved, count: rate.resueltasPorIa },
              { key: 'handed', label: 'Transferidas a un asesor', color: handed, count: rate.transferidas },
            ].map(({ count, ...r }) => ({
              ...r,
              cells: [formatInteger(count), share(count)],
              a11y: `${r.label}: ${formatInteger(count)} conversaciones, ${share(count)}`,
            }))}
          />
        </View>
      )}
    </ReportSection>
  );
}

function Reasons({ rate }: { rate: HandoffRateDTO }): ReactElement {
  const colors = useChartColors();
  const total = rate.transferidasPorMotivo.reduce((t, r) => t + r.conversaciones, 0);
  return (
    <ReportSection title="Motivo de la transferencia" description="Qué hizo que Sofi pasara la conversación a un asesor">
      {total === 0 ? (
        <SectionEmpty>Sofi no transfirió conversaciones en este periodo.</SectionEmpty>
      ) : (
        // The five reasons always, in priority order, so the list does not jump between periods.
        <HBars
          rows={rate.transferidasPorMotivo.map((r) => {
            const label = HANDOFF_REASON_LABEL[r.motivo];
            const value = `${formatInteger(r.conversaciones)} (${formatPercent(r.conversaciones / total)})`;
            return {
              key: r.motivo,
              label,
              muted: r.conversaciones === 0,
              series: [{ value: r.conversaciones, color: colors.series[1] as string }],
              valueLabel: value,
              a11y: `${label}: ${formatInteger(r.conversaciones)} conversaciones, ${formatPercent(r.conversaciones / total)}`,
            };
          })}
        />
      )}
    </ReportSection>
  );
}

/** Handoff rate (HU-REP-02): how much of what Sofi handles ends with a person, and why. */
export function HandoffScreen(): ReactElement {
  const { range } = usePeriodRange();
  const query = reportsHooks.useHandoffRate(range);
  return (
    <ReportScreen query={query} subtitle={(d) => formatReportRange(d.rango.desde, d.rango.hasta)}>
      {(rate) => (
        <>
          <KpiGrid items={kpisOf(rate)} />
          <Proportion rate={rate} />
          <Reasons rate={rate} />
        </>
      )}
    </ReportScreen>
  );
}
