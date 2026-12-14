import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { civilDay, effectiveRange, PERIOD_LABEL, type PeriodPreset } from '@sofiapp/core';

/**
 * Periodo de un reporte en la URL (`?periodo=7d`, `?periodo=personalizado&desde=…&hasta=…`).
 * Compartido por el tablero global (HU-SAAS-03) y el reporte por asesor (HU-REP-01): un enlace
 * reproduce exactamente el periodo que estaba mirando quien lo compartió.
 */

// MOB-17: presets, labels and ranges live in `@sofiapp/core` (shared with the mobile app).
export type PeriodoPreset = PeriodPreset;
export const PERIODO_LABEL = PERIOD_LABEL;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` en la zona horaria del navegador: es "hoy" para quien mira el reporte. */
export const isoDia = civilDay;

export interface PeriodParams {
  presets: readonly PeriodoPreset[];
  preset: PeriodoPreset;
  /** Fechas crudas del modo personalizado (`''` si no hay). */
  desde: string;
  hasta: string;
  /** El modo personalizado tiene la fecha final antes que la inicial. */
  invertido: boolean;
  /** Rango efectivo a enviar al API. Vacío = sin filtro (o el default del backend). */
  rango: { desde?: string; hasta?: string };
  setPreset: (preset: PeriodoPreset) => void;
  setFecha: (campo: 'desde' | 'hasta', valor: string) => void;
}

interface Options {
  presets: readonly PeriodoPreset[];
  defaultPreset: PeriodoPreset;
}

export function usePeriodParams({ presets, defaultPreset }: Options): PeriodParams {
  const [params, setParams] = useSearchParams();

  const crudo = params.get('periodo');
  const preset = presets.includes(crudo as PeriodoPreset) ? (crudo as PeriodoPreset) : defaultPreset;
  const desde = FECHA.test(params.get('desde') ?? '') ? (params.get('desde') as string) : '';
  const hasta = FECHA.test(params.get('hasta') ?? '') ? (params.get('hasta') as string) : '';
  const invertido = preset === 'personalizado' && desde !== '' && hasta !== '' && hasta < desde;

  // Un rango invertido no se envía (sería un 400): el formulario ya lo señala.
  const rango = useMemo(() => effectiveRange(preset, desde, hasta, new Date()).range, [preset, desde, hasta]);

  function update(cambios: Record<string, string | undefined>): void {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(cambios)) {
          if (v === undefined || v === '') next.delete(k);
          else next.set(k, v);
        }
        // Cambiar el periodo cambia el conjunto: la página anterior deja de tener sentido.
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  }

  return {
    presets,
    preset,
    desde,
    hasta,
    invertido,
    rango,
    setPreset: (p) =>
      update({
        periodo: p === defaultPreset ? undefined : p,
        ...(p === 'personalizado' ? {} : { desde: undefined, hasta: undefined }),
      }),
    setFecha: (campo, valor) => update({ [campo]: valor }),
  };
}
