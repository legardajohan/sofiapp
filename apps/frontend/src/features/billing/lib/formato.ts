import type { PeriodoCobro } from '../types/index.js';

const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** `"119000.00"` → `$ 119.000`. Solo formatea: el desglose lo calcula el backend (ADR 0005 §3). */
export function formatCop(valor: string): string {
  const n = Number(valor);
  return Number.isFinite(n) ? cop.format(n) : '—';
}

const fecha = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Bogota',
});

export function formatFecha(iso: string): string {
  return fecha.format(new Date(iso));
}

export const ETIQUETA_PERIODO: Record<PeriodoCobro, string> = {
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

export const MESES_PERIODO: Record<PeriodoCobro, number> = {
  mensual: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

export function textoPeriodo(p: PeriodoCobro): string {
  const m = MESES_PERIODO[p];
  return m === 1 ? '1 mes' : `${m} meses`;
}
