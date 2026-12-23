import {
  formatRate,
  hasResults,
  isBeforeMeasurement,
  liveResults,
  MEASUREMENT_START,
} from '@sofiapp/core';
import type { CampaignDetalleDTO, EstadoCampana } from '../types.js';

// MOB-16: the rules moved to `@sofiapp/core` (shared with the mobile app); same names here.

/** `0.4231` → «42,3 %». Sin base para calcularla, una raya: un 0 % diría algo que no pasó. */
export const formatearTasa = formatRate;

/** Desde cuándo se miden lecturas, respuestas y conversiones (despliegue de HU-MARK-04). */
export const INICIO_MEDICION = MEASUREMENT_START;

export function esAnteriorALaMedicion(campana: Pick<CampaignDetalleDTO, 'iniciadaAt'>): boolean {
  return isBeforeMeasurement(campana);
}

export function tieneResultados(estado: EstadoCampana): boolean {
  return hasResults(estado);
}

/** Si los resultados pueden seguir moviéndose: mientras envía y durante la ventana de conversión. */
export function resultadosVivos(
  campana: Pick<CampaignDetalleDTO, 'estado' | 'iniciadaAt'>,
  conversionDias: number,
): boolean {
  return liveResults(campana, conversionDias);
}

/** `'2026-10-03'` → la fecha local de ese día, sin pasar por UTC (que la correría un día atrás). */
function fechaDeDia(dia: string): Date {
  const [anio, mes, d] = dia.split('-').map(Number);
  return new Date(anio ?? 1970, (mes ?? 1) - 1, d ?? 1);
}

/** «3 oct» — para los ejes, donde cabe poco. */
export function formatearDiaCorto(dia: string): string {
  return fechaDeDia(dia).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}

/** «viernes, 3 de octubre» — para el tooltip, donde importa el día de la semana. */
export function formatearDiaLargo(dia: string): string {
  return fechaDeDia(dia).toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}
