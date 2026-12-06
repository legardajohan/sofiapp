import type { CardBrand, PeriodoCobro } from '../types/index.js';

const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** `"119000.00"` → `$ 119.000`. Format only: the backend computes the breakdown (ADR 0005 §3). */
export function formatCop(value: string): string {
  const n = Number(value);
  return Number.isFinite(n) ? cop.format(n) : '—';
}

const dateFormat = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Bogota',
});

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** User-facing labels (Spanish) keyed by the legacy billing-period values. */
export const PERIOD_LABEL: Record<PeriodoCobro, string> = {
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

export const PERIOD_MONTHS: Record<PeriodoCobro, number> = {
  mensual: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

export function periodDurationText(p: PeriodoCobro): string {
  const months = PERIOD_MONTHS[p];
  return months === 1 ? '1 mes' : `${months} meses`;
}

/** «Quedan N días» / «Queda 1 día» / «Vence hoy» (0). */
export function daysRemainingText(days: number): string {
  if (days <= 0) return 'Vence hoy';
  return days === 1 ? 'Queda 1 día' : `Quedan ${days} días`;
}

/** «Vigente del 1 nov 2026 al 1 feb 2027». */
export function validityRangeText(from: string | null, to: string | null): string | null {
  if (!from || !to) return null;
  return `Vigente del ${formatDate(from)} al ${formatDate(to)}`;
}

const dateTimeFormat = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});

/** Date and time in the Bogotá time zone, e.g. «6 dic 2026, 10:00 a. m.». */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

export const CARD_BRAND_LABEL: Record<CardBrand, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard' };

/** «12/2030», or null when the card has no known expiry. */
export function formatCardExpiry(month: number | null, year: number | null): string | null {
  if (month === null || year === null) return null;
  return `${String(month).padStart(2, '0')}/${year}`;
}
