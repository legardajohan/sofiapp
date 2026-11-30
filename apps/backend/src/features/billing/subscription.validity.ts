import { MESES_POR_PERIODO_COBRO } from '@sofiapp/shared';
import type { PeriodoCobro } from '@sofiapp/shared';
import type { IValidity, IValiditySnapshot } from './billing.types.js';

function daysInMonthUtc(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * Adds calendar months in UTC, clamping the day to the last day of the target month
 * (2027-01-31 + 1 month = 2027-02-28). Time of day (UTC) is preserved.
 */
export function addCalendarMonthsUtc(from: Date, months: number): Date {
  const totalMonths = from.getUTCFullYear() * 12 + from.getUTCMonth() + months;
  const year = Math.floor(totalMonths / 12);
  const month = totalMonths % 12;
  const day = Math.min(from.getUTCDate(), daysInMonthUtc(year, month));
  const result = new Date(from.getTime());
  result.setUTCFullYear(year, month, day);
  return result;
}

/**
 * D3: an `activa` subscription still in force is extended from its `vigenciaHasta` (keeping its
 * `vigenciaDesde`); anything else (none, `sin_plan`, `vencida`, expired `activa`) counts from `now`.
 */
export function computeValidity(
  current: IValiditySnapshot | null,
  period: PeriodoCobro,
  now: Date,
): IValidity {
  const months = MESES_POR_PERIODO_COBRO[period];
  const currentEnd = current?.estado === 'activa' ? current.vigenciaHasta : null;
  if (current && currentEnd && currentEnd > now) {
    return {
      vigenciaDesde: current.vigenciaDesde ?? now,
      vigenciaHasta: addCalendarMonthsUtc(currentEnd, months),
    };
  }
  return { vigenciaDesde: now, vigenciaHasta: addCalendarMonthsUtc(now, months) };
}
