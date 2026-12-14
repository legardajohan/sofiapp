import {
  dailyAverage,
  formatDayLong,
  formatDayShort,
  formatHour,
  formatHourSlot,
  formatInteger,
  formatPercent,
  formatReportRange,
} from '@sofiapp/core';
import type { PeakHoursDTO } from '@sofiapp/shared/reports';
import type { ReactElement } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { useChartColors, withAlpha } from '../chart-colors';
import { ChartFrame, ChartValues } from '../chart-values';
import { reportsHooks } from '../hooks';
import { KpiGrid, ReportSection, SectionEmpty, type Kpi } from '../kpi-grid';
import { usePeriodRange } from '../period.store';
import { ReportScreen } from '../report-screen';

function kpisOf(report: PeakHoursDTO): Kpi[] {
  const { totales, pico, diaPico, porDia } = report;
  return [
    pico
      ? {
          accent: true,
          label: 'Hora pico',
          value: formatHourSlot(pico.hora),
          detail: `${formatInteger(pico.entrantes)} recibidos, ${formatPercent(pico.entrantes / totales.entrantes)} del total`,
        }
      : { accent: true, label: 'Hora pico', value: 'Sin datos', detail: 'Ningún cliente escribió en el periodo' },
    { label: 'Mensajes recibidos', value: formatInteger(totales.entrantes), detail: `${formatInteger(totales.salientes)} enviados en el mismo periodo` },
    {
      label: 'Día de más demanda',
      value: diaPico ? formatInteger(diaPico.entrantes) : '0',
      detail: diaPico ? formatDayLong(diaPico.fecha) : 'Sin mensajes recibidos',
    },
    {
      label: 'Promedio diario',
      value: formatInteger(Math.round(dailyAverage(report))),
      detail: `Recibidos por día en ${formatInteger(porDia.length)} días`,
    },
  ];
}

interface Bar {
  key: string;
  axis: string;
  label: string;
  entrantes: number;
  salientes: number;
  peak: boolean;
}

/**
 * Received messages (the demand) as bars, the peak in the strong hue and the rest in a lighter one;
 * received and sent of every slot are listed as text. One measure, one axis.
 */
function VolumeBars({ bars, testID }: { bars: Bar[]; testID: string }): ReactElement {
  const colors = useChartColors();
  // The card's inner width: screen minus its margin and padding (16 + 16 on each side).
  const width = useWindowDimensions().width - 64;
  const barWidth = bars.length > 16 ? 8 : 14;
  const strong = colors.series[0] as string;
  return (
    <View className="gap-3">
      {width > 0 ? (
        <ChartFrame testID={testID}>
          <BarChart
            data={bars.map((b) => ({
              value: b.entrantes,
              label: b.axis,
              frontColor: b.peak ? strong : withAlpha(strong, 0.45),
            }))}
            width={width - 40}
            height={160}
            barWidth={barWidth}
            spacing={bars.length > 16 ? 4 : 8}
            noOfSections={4}
            barBorderTopLeftRadius={4}
            barBorderTopRightRadius={4}
            yAxisThickness={0}
            xAxisColor={colors.axis}
            rulesColor={colors.rule}
            yAxisTextStyle={{ color: colors.label, fontSize: 10 }}
            xAxisLabelTextStyle={{ color: colors.label, fontSize: 9 }}
            isAnimated={false}
          />
        </ChartFrame>
      ) : null}
      <ChartValues
        title="Recibidos · enviados"
        rows={bars
          .filter((b) => b.entrantes + b.salientes > 0)
          .map((b) => ({
            key: b.key,
            label: b.peak ? `${b.label} (pico)` : b.label,
            value: `${formatInteger(b.entrantes)} · ${formatInteger(b.salientes)}`,
          }))}
      />
    </View>
  );
}

/** Peak hours (HU-REP-04): when customers write, by hour and by day, in the phone's zone. */
export function PeakHoursScreen(): ReactElement {
  const { range } = usePeriodRange();
  const query = reportsHooks.usePeakHours(range);
  return (
    <ReportScreen
      query={query}
      subtitle={(d) => `${formatReportRange(d.rango.desde, d.rango.hasta)}. Horas en tu zona: ${d.timezone}`}
    >
      {(report) => {
        const empty = report.totales.mensajes === 0;
        return (
          <>
            <KpiGrid items={kpisOf(report)} />
            <ReportSection
              title="Por hora del día"
              description="Mensajes recibidos de todo el periodo sumados por hora. El tono fuerte marca la hora pico."
            >
              {empty ? (
                <SectionEmpty>No hubo mensajes en este periodo.</SectionEmpty>
              ) : (
                <VolumeBars
                  testID="peak-hours-chart"
                  bars={report.porHora.map((h) => ({
                    key: String(h.hora),
                    axis: h.hora % 6 === 0 ? formatHour(h.hora) : '',
                    label: formatHourSlot(h.hora),
                    entrantes: h.entrantes,
                    salientes: h.salientes,
                    peak: report.pico?.hora === h.hora,
                  }))}
                />
              )}
            </ReportSection>
            <ReportSection title="Por día" description="Mensajes recibidos cada día del periodo. El tono fuerte marca el día de más demanda.">
              {empty ? (
                <SectionEmpty>No hubo mensajes en este periodo.</SectionEmpty>
              ) : (
                <VolumeBars
                  testID="peak-days-chart"
                  bars={report.porDia.map((d, i) => ({
                    key: d.fecha,
                    axis: i % Math.max(1, Math.ceil(report.porDia.length / 6)) === 0 ? formatDayShort(d.fecha) : '',
                    label: formatDayLong(d.fecha),
                    entrantes: d.entrantes,
                    salientes: d.salientes,
                    peak: report.diaPico?.fecha === d.fecha,
                  }))}
                />
              )}
            </ReportSection>
          </>
        );
      }}
    </ReportScreen>
  );
}
