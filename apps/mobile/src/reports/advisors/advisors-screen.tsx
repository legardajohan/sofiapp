import {
  formatActiveTime,
  formatInteger,
  formatPercent,
  formatReportRange,
  groupForBackend,
  type UserRoleFilter,
} from '@sofiapp/core';
import type { AdvisorReportDTO, Granularity } from '@sofiapp/shared/reports';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { reportsHooks } from '../hooks';
import { KpiGrid, type Kpi } from '../kpi-grid';
import { usePeriodRange } from '../period.store';
import { ReportScreen } from '../report-screen';
import { RoleFilter } from '../role-filter';
import { AdvisorActivity } from './advisor-activity';
import { AdvisorBars } from './advisor-bars';
import { AdvisorCards } from './advisor-cards';

const EVERYONE: UserRoleFilter = { group: undefined, person: undefined };

function kpisOf(report: AdvisorReportDTO): Kpi[] {
  const { totales, sinAsignar } = report;
  const withTime = report.porAsesor.filter((r) => r.segundosActivos > 0).length;
  return [
    {
      accent: true,
      label: 'Ventas cerradas',
      value: formatInteger(totales.ventas),
      detail: `${formatPercent(totales.tasaCierre)} de las conversaciones atendidas`,
    },
    { label: 'Asesores', value: formatInteger(totales.asesores), detail: 'Con cuenta activa o con cifras en el periodo' },
    {
      label: 'Conversaciones atendidas',
      value: formatInteger(totales.conversacionesAtendidas),
      detail:
        sinAsignar.conversacionesAtendidas > 0
          ? `${formatInteger(sinAsignar.conversacionesAtendidas)} sin asesor asignado`
          : 'Con al menos una respuesta de un asesor',
    },
    { label: 'Asignadas activas', value: formatInteger(totales.asignadasActivas), detail: 'A cargo de un asesor y con mensajes' },
    {
      label: 'Tiempo activo',
      value: formatActiveTime(totales.segundosActivos),
      detail: withTime > 0 ? `Promedio de ${formatActiveTime(totales.segundosActivos / withTime)} por asesor` : 'Nadie registró actividad en el periodo',
    },
  ];
}

/**
 * Team productivity (HU-REP-01, HU-REP-06). Three independent «role + person» filters, like the web:
 * KPIs and bars (sent as `grupo`), active time (role sent; person highlighted) and the detail (local).
 */
export function AdvisorsScreen(): ReactElement {
  const { range } = usePeriodRange();
  const [who, setWho] = useState<UserRoleFilter>(EVERYONE);
  const [activityFilter, setActivityFilter] = useState<UserRoleFilter>(EVERYONE);
  const [cardsFilter, setCardsFilter] = useState<UserRoleFilter>(EVERYONE);
  const [granularity, setGranularity] = useState<Granularity>('dia');
  const group = groupForBackend(who);

  const report = reportsHooks.useAdvisorReport({ ...range, ...(group ? { grupo: group } : {}) });
  // The detail starts from the whole company and filters on the phone.
  const company = reportsHooks.useAdvisorReport(range);
  const activity = reportsHooks.useAdvisorActivity({
    ...range,
    granularidad: granularity,
    ...(activityFilter.group ? { grupo: activityFilter.group } : {}),
  });

  return (
    <ReportScreen
      query={report}
      also={[company, activity]}
      subtitle={(data) => formatReportRange(data.rango.desde, data.rango.hasta)}
    >
      {(data) => (
        <>
          <View className="px-4">
            <RoleFilter value={who} onChange={setWho} label="Quiénes" allLabel="Toda la empresa" testID="who-filter" />
          </View>
          <KpiGrid items={kpisOf(data)} />
          <AdvisorBars rows={data.porAsesor} />
          <AdvisorActivity
            activity={activity.data}
            loading={activity.isPending}
            granularity={granularity}
            onGranularity={setGranularity}
            filter={activityFilter}
            filterControl={
              <RoleFilter value={activityFilter} onChange={setActivityFilter} label="Rol del tiempo activo" testID="activity-filter" />
            }
          />
          <AdvisorCards
            report={company.data}
            filter={cardsFilter}
            filterControl={<RoleFilter value={cardsFilter} onChange={setCardsFilter} label="Rol del detalle" testID="cards-filter" />}
          />
        </>
      )}
    </ReportScreen>
  );
}
