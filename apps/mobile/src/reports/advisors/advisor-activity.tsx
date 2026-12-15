import {
  activityPoints,
  buildActivitySeries,
  formatActiveTime,
  formatDayShort,
  formatMonth,
  type UserRoleFilter,
} from '@sofiapp/core';
import type { AdvisorActivityDTO, Granularity } from '@sofiapp/shared/reports';
import type { ReactElement } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { BarChart, type stackDataItem } from 'react-native-gifted-charts';
import { Text } from '@/components/ui/text';
import { useChartColors } from '../chart-colors';
import { ChartFrame, ChartValues } from '../chart-values';
import { Chips } from '@/components/chips';
import { Legend } from '../hbars';
import { ReportSection, SectionEmpty } from '../kpi-grid';

const GRANULARITY_OPTIONS = [
  { value: 'dia' as const, label: 'Día' },
  { value: 'semana' as const, label: 'Semana' },
  { value: 'mes' as const, label: 'Mes' },
];

/** Room for an axis label («15 dic», «oct 2026»), wider than a bar's own slot. */
const AXIS_LABEL_WIDTH = 48;

const DESCRIPTION: Record<Granularity, string> = {
  dia: 'Horas con SofiApp abierto y en uso, por día',
  semana: 'Horas con SofiApp abierto y en uso, por semana (de lunes a domingo)',
  mes: 'Horas con SofiApp abierto y en uso, por mes',
};

export interface ActivityStack {
  value: number;
  color: string;
  marginBottom: number;
}

/**
 * One bar's stacks, in hours. Empty segments are dropped, but a period with no activity keeps a
 * single zero-height stack: gifted-charts reads `stacks[0]` and crashes on an empty array.
 */
export function activityStacks(segments: { seconds: number; color: string }[], gap: number): ActivityStack[] {
  const stacks = segments
    .map((s) => ({ value: s.seconds / 3600, color: s.color, marginBottom: gap }))
    .filter((st) => st.value > 0);
  const first = segments[0];
  return stacks.length > 0 || !first ? stacks : [{ value: 0, color: first.color, marginBottom: 0 }];
}

function periodLabel(period: string, g: Granularity): string {
  if (g === 'mes') return formatMonth(period);
  return g === 'semana' ? `Semana del ${formatDayShort(period)}` : formatDayShort(period);
}

interface AdvisorActivityProps {
  activity: AdvisorActivityDTO | undefined;
  loading: boolean;
  granularity: Granularity;
  onGranularity(g: Granularity): void;
  /** The person picked in this section's filter: highlighted, keeping their color. */
  filter: UserRoleFilter;
  filterControl: ReactElement;
}

/** Active time per period (HU-REP-06): stacked bars per person, in hours; one axis, all time. */
export function AdvisorActivity({ activity, loading, granularity, onGranularity, filter, filterControl }: AdvisorActivityProps): ReactElement {
  const colors = useChartColors();
  // The card's inner width: screen minus its margin and padding (16 + 16 on each side).
  const width = useWindowDimensions().width - 64;
  const series = activity ? buildActivitySeries(activity, filter.person) : [];
  const points = activity ? activityPoints(activity, series) : [];
  const colorOf = (c: number | 'others'): string => (c === 'others' ? colors.others : (colors.series[c] as string));
  const hasData = points.some((p) => Object.values(p.values).some((v) => v > 0));
  const several = series.length > 1;
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const axisLabelStyle = { color: colors.label, fontSize: 10, textAlign: 'center' as const };

  return (
    <ReportSection
      title="Tiempo activo"
      description={DESCRIPTION[granularity]}
      controls={
        <View className="gap-2">
          {filterControl}
          <Chips options={GRANULARITY_OPTIONS} value={granularity} onChange={onGranularity} label="Agrupar por" testID="granularity" />
        </View>
      }
    >
      {loading && !activity ? (
        <Text className="py-6 text-center text-sm text-muted-foreground">Cargando…</Text>
      ) : !hasData ? (
        <SectionEmpty>
          {filter.person
            ? 'Esta persona no tiene tiempo activo en el periodo.'
            : 'Todavía no hay tiempo activo en este periodo. El registro empezó con esta versión de SofiApp, así que los días anteriores aparecen vacíos.'}
        </SectionEmpty>
      ) : (
        <View className="gap-3">
          {several ? <Legend items={series.map((s) => ({ label: s.label, color: colorOf(s.color) }))} /> : null}
          {width > 0 ? (
            <ChartFrame testID="activity-chart">
              <BarChart
                stackData={points.map((p, i): stackDataItem => ({
                  // About six labels whatever the period, each with room beyond its bar (MOB-20 D5).
                  ...(i % labelEvery === 0
                    ? {
                        label: granularity === 'mes' ? formatMonth(p.periodo) : formatDayShort(p.periodo),
                        labelWidth: AXIS_LABEL_WIDTH,
                        labelTextStyle: axisLabelStyle,
                      }
                    : {}),
                  stacks: activityStacks(
                    series.map((s) => ({ seconds: p.values[s.key] ?? 0, color: colorOf(s.color) })),
                    several ? 2 : 0,
                  ),
                }))}
                width={width - 40}
                height={180}
                barWidth={16}
                spacing={14}
                noOfSections={4}
                barBorderTopLeftRadius={4}
                barBorderTopRightRadius={4}
                yAxisThickness={0}
                xAxisColor={colors.axis}
                rulesColor={colors.rule}
                yAxisTextStyle={{ color: colors.label, fontSize: 10 }}
                xAxisLabelTextStyle={axisLabelStyle}
                formatYLabel={(v: string) => `${Math.round(Number(v))} h`}
                isAnimated={false}
              />
            </ChartFrame>
          ) : null}
          <ChartValues
            title="Por persona en el periodo"
            rows={series.map((s) => ({
              key: s.key,
              label: s.label,
              color: colorOf(s.color),
              value: formatActiveTime(points.reduce((t, p) => t + (p.values[s.key] ?? 0), 0)),
            }))}
          />
          <ChartValues
            title={granularity === 'dia' ? 'Por día' : granularity === 'semana' ? 'Por semana' : 'Por mes'}
            rows={points
              .filter((p) => Object.values(p.values).some((v) => v > 0))
              .map((p) => ({
                key: p.periodo,
                label: periodLabel(p.periodo, granularity),
                value: formatActiveTime(Object.values(p.values).reduce((t, v) => t + v, 0)),
              }))}
          />
        </View>
      )}
    </ReportSection>
  );
}

