import { formatInteger, formatPercent, formatReportRange, topProductRows } from '@sofiapp/core';
import { TOP_DEFAULT, TOP_OPTIONS, type TopProductsDTO } from '@sofiapp/shared/reports';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useChartColors } from '../chart-colors';
import { Chips } from '@/components/chips';
import { HBars } from '../hbars';
import { reportsHooks } from '../hooks';
import { KpiGrid, ReportSection, SectionEmpty, type Kpi } from '../kpi-grid';
import { usePeriodRange } from '../period.store';
import { ReportScreen } from '../report-screen';

const TOPS = TOP_OPTIONS.map((t): { value: number; label: string } => ({ value: t, label: `Top ${t}` }));

function kpisOf(report: TopProductsDTO): Kpi[] {
  const leader = report.ranking[0];
  const coverage = report.totalConsultas ? report.clasificadas / report.totalConsultas : 0;
  return [
    leader
      ? {
          accent: true,
          label: 'Producto más consultado',
          value: leader.nombre,
          detail: `${formatInteger(leader.conversaciones)} conversaciones, ${formatPercent(leader.share)} de las clasificadas`,
        }
      : { accent: true, label: 'Producto más consultado', value: 'Sin datos', detail: 'Ninguna conversación tiene producto todavía' },
    { label: 'Consultas', value: formatInteger(report.totalConsultas), detail: 'Conversaciones en las que escribió el cliente' },
    { label: 'Clasificadas', value: formatInteger(report.clasificadas), detail: `${formatPercent(coverage)} de las consultas` },
    { label: 'Sin clasificar', value: formatInteger(report.sinClasificar), detail: 'La IA todavía no les asignó un producto' },
  ];
}

function Ranking({ report, top, onTop }: { report: TopProductsDTO; top: number; onTop(t: number): void }): ReactElement {
  const colors = useChartColors();
  const rows = topProductRows(report);
  const retired = new Set(report.ranking.filter((p) => !p.enCatalogo).map((p) => p.clave));
  return (
    <ReportSection
      title="Ranking de productos"
      description="Conversaciones por producto consultado. El porcentaje es sobre las conversaciones clasificadas."
      controls={<Chips options={TOPS} value={top} onChange={onTop} label="Tamaño del ranking" testID="top" />}
    >
      {!report.catalogoDisponible ? (
        <SectionEmpty>
          Carga tus productos en la tarjeta «Productos y servicios» de la base de conocimiento, desde el panel web. Con
          ellos, la IA empieza a identificar qué consulta cada cliente.
        </SectionEmpty>
      ) : report.totalConsultas === 0 ? (
        <SectionEmpty>Ningún cliente escribió en este periodo.</SectionEmpty>
      ) : rows.length === 0 ? (
        <SectionEmpty>
          La IA todavía no clasificó las conversaciones de este periodo. Se clasifican a medida que Sofi las atiende.
        </SectionEmpty>
      ) : (
        <View className="gap-3">
          <HBars
            rows={rows.map((r) => ({
              key: r.key,
              label: r.nombre,
              muted: r.kind !== 'producto',
              // «Resto» and «Otros» are not a product: neutral ink, never a series hue.
              series: [{ value: r.conversaciones, color: r.kind === 'producto' ? (colors.series[0] as string) : colors.others }],
              valueLabel: r.label,
              note: retired.has(r.key) ? 'Ya no está en tu base de conocimiento' : undefined,
              a11y: `${r.nombre}: ${formatInteger(r.conversaciones)} conversaciones, ${formatPercent(r.share)} de las clasificadas${retired.has(r.key) ? '. Ya no está en tu base de conocimiento' : ''}`,
            }))}
          />
          {retired.size > 0 ? (
            <Text className="text-xs text-muted-foreground">
              Los productos marcados ya no están en tu base de conocimiento; se cuentan por las conversaciones del periodo.
            </Text>
          ) : null}
        </View>
      )}
    </ReportSection>
  );
}

/** Most asked products (HU-REP-03): the ranking in horizontal bars, top 5/10/20. */
export function TopProductsScreen(): ReactElement {
  const { range } = usePeriodRange();
  const [top, setTop] = useState<number>(TOP_DEFAULT);
  const query = reportsHooks.useTopProducts({ ...range, top });
  return (
    <ReportScreen query={query} subtitle={(d) => formatReportRange(d.rango.desde, d.rango.hasta)}>
      {(report) => (
        <>
          <KpiGrid items={kpisOf(report)} />
          <Ranking report={report} top={top} onTop={setTop} />
        </>
      )}
    </ReportScreen>
  );
}
