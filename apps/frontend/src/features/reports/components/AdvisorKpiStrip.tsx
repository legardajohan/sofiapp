import { DollarSign, Headset, MessageSquareReply, Timer, UserCheck } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { KpiCell, KpiStripCard, KpiStripSkeleton } from '@/components/charts/KpiCell';
import { formatInteger, formatPercent } from '@sofiapp/core';
import { formatDuracion } from '../lib/duracion-format.js';
import type { AdvisorReport } from '../types/index.js';

interface Props {
  report: AdvisorReport | undefined;
  isLoading: boolean;
}

// Mismo lenguaje que el KpiStrip del tablero global (HU-SAAS-03): una franja con divisores de 1px.
// Cinco celdas: en dos columnas, Ventas ocupa la fila entera para que no quede un hueco.
const COLUMNAS = 'grid-cols-2 xl:grid-cols-5';

/** Totales del equipo en el periodo. La celda con acento es Ventas, con su tasa de cierre. */
export function AdvisorKpiStrip({ report, isLoading }: Props): React.ReactElement {
  if (isLoading || !report) {
    return <KpiStripSkeleton count={5} columns={COLUMNAS} />;
  }

  const { totales, sinAsignar } = report;
  const conTiempo = report.porAsesor.filter((f) => f.segundosActivos > 0).length;

  return (
    <KpiStripCard columns={COLUMNAS}>
      <KpiCell
        icon={Headset}
        label="Asesores"
        value={formatInteger(totales.asesores)}
        detail="Con cuenta activa o con cifras en el periodo"
      />
      <KpiCell
        icon={MessageSquareReply}
        label="Conversaciones atendidas"
        value={formatInteger(totales.conversacionesAtendidas)}
        detail={
          sinAsignar.conversacionesAtendidas > 0
            ? `${formatInteger(sinAsignar.conversacionesAtendidas)} sin asesor asignado`
            : 'Con al menos una respuesta de un asesor'
        }
      />
      <KpiCell
        icon={UserCheck}
        label="Asignadas activas"
        value={formatInteger(totales.asignadasActivas)}
        detail="A cargo de un asesor y con mensajes"
      />
      <KpiCell
        icon={Timer}
        label="Tiempo activo"
        value={formatDuracion(totales.segundosActivos)}
        detail={
          conTiempo > 0
            ? `Promedio de ${formatDuracion(totales.segundosActivos / conTiempo)} por asesor`
            : 'Nadie registró actividad en el periodo'
        }
      />
      <KpiCell
        accent
        className="col-span-2 xl:col-span-1"
        icon={DollarSign}
        label="Ventas cerradas"
        value={formatInteger(totales.ventas)}
        detail={`${formatPercent(totales.tasaCierre)} de las conversaciones atendidas`}
      >
        <Progress
          value={Math.min(100, totales.tasaCierre * 100)}
          className="mt-1 h-1.5 bg-primary/15"
          aria-label={`Tasa de cierre: ${formatPercent(totales.tasaCierre)}`}
        />
      </KpiCell>
    </KpiStripCard>
  );
}
