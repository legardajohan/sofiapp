import {
  formatInteger,
  formatPercent,
  ROLE_SECTIONS,
  rolesPresent,
  rowsForRole,
  rowsWithFigures,
  type ChartRole,
} from '@sofiapp/core';
import type { AdvisorRowDTO } from '@sofiapp/shared/reports';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { useChartColors } from '../chart-colors';
import { Chips } from '@/components/chips';
import { HBars, Legend } from '../hbars';
import { ReportSection, SectionEmpty } from '../kpi-grid';

type View_ = 'comparar' | 'tasa';

const VIEWS = [
  { value: 'comparar' as const, label: 'Comparar' },
  { value: 'tasa' as const, label: 'Tasa de cierre' },
];

/**
 * Per person (HU-REP-01): handled and sales side by side on one scale, or the close rate on its own
 * (another unit, never a second axis). AUTH-06: compared within one role, advisors first.
 */
export function AdvisorBars({ rows }: { rows: readonly AdvisorRowDTO[] }): ReactElement {
  const colors = useChartColors();
  const [view, setView] = useState<View_>('comparar');
  const [picked, setPicked] = useState<ChartRole | null>(null);
  const withFigures = rowsWithFigures(rows);
  const present = rolesPresent(withFigures);
  const role: ChartRole = picked ?? present[0] ?? 'todos';
  const shown = rowsForRole(withFigures, role);
  const roleOptions = [
    ...ROLE_SECTIONS.filter((s) => present.includes(s.role)).map((s) => ({ value: s.role as ChartRole, label: s.label })),
    { value: 'todos' as ChartRole, label: 'Todos los roles' },
  ];
  const handled = colors.series[0] as string;
  const sales = colors.series[1] as string;

  return (
    <ReportSection
      title="Por persona"
      description={view === 'comparar' ? 'Conversaciones atendidas y ventas cerradas en el periodo' : 'Ventas cerradas por cada conversación atendida'}
      controls={
        <View className="gap-2">
          <Chips options={VIEWS} value={view} onChange={setView} label="Vista" testID="bars-view" />
          {present.length > 1 ? (
            <Chips options={roleOptions} value={role} onChange={setPicked} label="Rol que se compara" testID="bars-role" />
          ) : null}
        </View>
      }
    >
      {shown.length === 0 ? (
        <SectionEmpty>Nadie atendió conversaciones ni cerró ventas en este periodo.</SectionEmpty>
      ) : view === 'comparar' ? (
        <View className="gap-3">
          <Legend items={[{ label: 'Atendidas', color: handled }, { label: 'Ventas', color: sales }]} />
          <HBars
            rows={shown.map((r) => ({
              key: r.asesorId,
              label: r.nombre,
              series: [
                { value: r.conversacionesAtendidas, color: handled },
                { value: r.ventas, color: sales },
              ],
              valueLabel: `${formatInteger(r.conversacionesAtendidas)} ${r.conversacionesAtendidas === 1 ? 'atendida' : 'atendidas'}, ${formatInteger(r.ventas)} ${r.ventas === 1 ? 'venta' : 'ventas'}`,
              a11y: `${r.nombre}: ${formatInteger(r.conversacionesAtendidas)} atendidas, ${formatInteger(r.ventas)} ventas`,
            }))}
          />
        </View>
      ) : (
        <HBars
          max={Math.max(0.01, ...shown.map((r) => r.tasaCierre))}
          rows={shown.map((r) => ({
            key: r.asesorId,
            label: r.nombre,
            series: [{ value: r.tasaCierre, color: sales }],
            valueLabel: formatPercent(r.tasaCierre),
            a11y: `${r.nombre}: tasa de cierre ${formatPercent(r.tasaCierre)}`,
          }))}
        />
      )}
    </ReportSection>
  );
}
