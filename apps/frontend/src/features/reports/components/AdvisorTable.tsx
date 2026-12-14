import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  advisorTotals,
  defaultOrder,
  formatInteger,
  formatPercent,
  rowInFilter,
  sectionsByRole,
  sortAdvisorRows,
  type AdvisorSortField,
  type SortOrder,
  type UserRoleFilter,
} from '@sofiapp/core';
import { formatDuracion, formatHorasMinutos } from '../lib/duracion-format.js';
import type { AdvisorReport } from '../types/index.js';

interface Props {
  /** El reporte de TODA la empresa: la tabla filtra con su propio par «rol + persona» (AUTH-06). */
  report: AdvisorReport | undefined;
  isLoading: boolean;
  filtro?: UserRoleFilter;
  /** Los controles del filtro, en la cabecera de la tarjeta. */
  filtroSlot?: React.ReactNode;
}

// MOB-17: sorting, filtering, totals and role sections live in `@sofiapp/core`, shared with the mobile app.
type Campo = AdvisorSortField;
type Orden = SortOrder;

const COLUMNAS: Array<{ key: Campo; label: string; numerica: boolean }> = [
  { key: 'nombre', label: 'Asesor', numerica: false },
  { key: 'conversacionesAtendidas', label: 'Atendidas', numerica: true },
  { key: 'asignadasActivas', label: 'Asignadas activas', numerica: true },
  { key: 'ventas', label: 'Ventas', numerica: true },
  { key: 'tasaCierre', label: 'Tasa de cierre', numerica: true },
  { key: 'segundosActivos', label: 'Tiempo activo', numerica: true },
];

/**
 * Detalle por persona: la vista accesible de lo que resume el gráfico. AUTH-06: las filas van en
 * secciones por rol (el orden elegido se aplica dentro de cada una), para no poner a un asesor al
 * lado de un administrador como si fueran comparables. El orden es local (los datos
 * ya vienen completos, son pocas filas) y la fila "Sin asignar" cierra el cuadre con los totales.
 */
export function AdvisorTable({ report, isLoading, filtro, filtroSlot }: Props): React.ReactElement {
  const [campo, setCampo] = useState<Campo>('conversacionesAtendidas');
  const [orden, setOrden] = useState<Orden>('desc');
  const filtrado = !!filtro?.group;
  const filas = useMemo(
    () => sortAdvisorRows((report?.porAsesor ?? []).filter((f) => rowInFilter(f, filtro)), campo, orden),
    [report, campo, orden, filtro],
  );
  // Con filtro, los totales son los de las filas visibles: «sin asesor» no pertenece a ningún grupo.
  const totales = useMemo(() => (!report || !filtrado ? report?.totales : advisorTotals(filas)), [report, filtrado, filas]);
  const secciones = useMemo(
    () => sectionsByRole(filas).map((s) => ({ rol: s.role, etiqueta: s.label, filas: s.rows })),
    [filas],
  );
  const conTitulos = secciones.length > 1;
  const sinAsignar = report?.sinAsignar;
  const haySinAsignar = !filtrado && !!sinAsignar && sinAsignar.conversacionesAtendidas + sinAsignar.ventas > 0;

  function toggle(c: Campo): void {
    if (c === campo) setOrden(orden === 'asc' ? 'desc' : 'asc');
    else {
      setCampo(c);
      setOrden(defaultOrder(c));
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">Detalle por persona</CardTitle>
          <CardDescription>
            {filtrado
              ? 'Ordena por cualquier columna; los totales son los de las personas filtradas'
              : 'Ordena por cualquier columna; los totales incluyen lo que no tiene asesor'}
          </CardDescription>
        </div>
        {filtroSlot}
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                {COLUMNAS.map((col) => {
                  const activa = campo === col.key;
                  return (
                    <TableHead
                      key={col.key}
                      className={cn(col.numerica && 'text-right', col.key === 'nombre' && 'min-w-[180px]')}
                      aria-sort={activa ? (orden === 'asc' ? 'ascending' : 'descending') : 'none'}
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggle(col.key)}
                        className={cn(
                          'h-8 gap-1.5 px-2 font-medium',
                          col.numerica ? '-mr-2' : '-ml-2',
                          activa ? 'text-foreground' : 'text-muted-foreground',
                        )}
                      >
                        {col.label}
                        {!activa ? (
                          <ArrowUpDown className="size-3.5 opacity-40" aria-hidden="true" />
                        ) : orden === 'asc' ? (
                          <ArrowUp className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="size-3.5" aria-hidden="true" />
                        )}
                      </Button>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 4 }, (_, i) => (
                  <TableRow key={i}>
                    {COLUMNAS.map((col) => (
                      <TableCell key={col.key}>
                        <Skeleton className={cn('h-4', col.numerica ? 'ml-auto w-10' : 'w-32')} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}

              {!isLoading && filas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLUMNAS.length} className="h-24 text-center text-muted-foreground">
                    {filtrado ? 'Nadie de este filtro tiene datos en el periodo.' : 'Tu empresa aún no tiene asesores con cuenta en el panel.'}
                  </TableCell>
                </TableRow>
              )}

              {!isLoading &&
                secciones.flatMap((s) => [
                  ...(conTitulos
                    ? [
                        <TableRow key={`s-${s.rol}`} className="hover:bg-transparent">
                          <TableCell colSpan={COLUMNAS.length} className="bg-muted/40 py-1.5 text-xs font-medium text-muted-foreground">
                            {s.etiqueta}
                          </TableCell>
                        </TableRow>,
                      ]
                    : []),
                  ...s.filas.map((f) => (
                    <TableRow key={f.asesorId}>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <span className="font-medium text-foreground">{f.nombre}</span>
                          {f.esPrincipal && <span className="text-xs text-muted-foreground">principal</span>}
                          {!f.activo && (
                            <Badge variant="secondary" className="px-1.5 py-0 text-[11px] font-medium shadow-none">
                              Inactivo
                            </Badge>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatInteger(f.conversacionesAtendidas)}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">{formatInteger(f.asignadasActivas)}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-foreground">{formatInteger(f.ventas)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {f.conversacionesAtendidas === 0 ? '—' : formatPercent(f.tasaCierre)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums" title={formatDuracion(f.segundosActivos)}>
                        {f.segundosActivos === 0 ? '—' : formatHorasMinutos(f.segundosActivos)}
                      </TableCell>
                    </TableRow>
                  )),
                ])}

              {!isLoading && haySinAsignar && sinAsignar && (
                <TableRow className="text-muted-foreground">
                  <TableCell className="italic">Sin asesor asignado</TableCell>
                  <TableCell className="text-right tabular-nums">{formatInteger(sinAsignar.conversacionesAtendidas)}</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right tabular-nums">{formatInteger(sinAsignar.ventas)}</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                </TableRow>
              )}
            </TableBody>
            {!isLoading && report && totales && filas.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell className="font-medium">Total</TableCell>
                  <TableCell className="text-right tabular-nums">{formatInteger(totales.conversacionesAtendidas)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatInteger(totales.asignadasActivas)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatInteger(totales.ventas)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPercent(totales.tasaCierre)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatHorasMinutos(totales.segundosActivos)}</TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
