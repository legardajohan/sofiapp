import { formatCurrency } from '../../lib/currency.js';
import { PERIODOS_COBRO, type PeriodoCobro, type PreciosPlan } from './types/index.js';

/** Deriva el precio en COP a partir del precio en USD y la TRM. `undefined` si falta algún dato. */
export function precioEnCop(
  precioUsd: number | undefined,
  copRate: number | null | undefined,
): number | undefined {
  if (typeof precioUsd !== 'number' || !Number.isFinite(precioUsd)) return undefined;
  if (typeof copRate !== 'number' || !Number.isFinite(copRate)) return undefined;
  return precioUsd * copRate;
}

/** Margen en USD = precio − costo estimado. `undefined` si el precio no es un número válido. */
export function margenUsd(precioUsd: number | undefined, costoEstimado: number | undefined): number | undefined {
  if (typeof precioUsd !== 'number' || !Number.isFinite(precioUsd)) return undefined;
  return precioUsd - (costoEstimado ?? 0);
}

// ── Precios por periodo (HU-BILL-01) ─────────────────────────────────────────────────────────────
// Los importes llegan como string decimal (ADR 0005). Las cuentas se hacen con enteros en centavos
// (BigInt), nunca con `number` sobre el string; `Number(...)` solo se usa para FORMATEAR.

const MESES_POR_PERIODO: Record<PeriodoCobro, number> = {
  mensual: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

/** "119000.5" → 11900050n. `null` si no es un decimal con hasta 2 decimales. */
function aCentavos(valor: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(valor.trim());
  if (!m) return null;
  return BigInt(m[1] ?? '0') * 100n + BigInt((m[2] ?? '').padEnd(2, '0') || '0');
}

/** BigInt cents → '107100.00'. */
function centsToDecimal(cents: bigint): string {
  const whole = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, '0');
  return `${whole}.${frac}`;
}

/**
 * Monthly equivalent of a period total: total / months, ROUND_HALF_UP to 2 decimals, computed in
 * BigInt cents (same rule as the backend billing catalog). The API of the superadmin does not send
 * it. `null` if `total` is not a valid decimal.
 */
export function monthlyEquivalentCop(total: string, period: PeriodoCobro): string | null {
  const cents = aCentavos(total);
  if (cents === null) return null;
  const months = BigInt(MESES_POR_PERIODO[period]);
  return centsToDecimal((cents * 2n + months) / (months * 2n));
}

/** Formatea un precio COP guardado como string. "—" si el periodo no se ofrece. */
export function formatPrecioCop(valor: string | null | undefined): string {
  if (valor === null || valor === undefined) return '—';
  return formatCurrency(Number(valor), 'COP');
}

/** Los periodos que sí tienen precio, en orden de presentación. */
export function periodosConPrecio(precios: PreciosPlan): PeriodoCobro[] {
  return PERIODOS_COBRO.filter((p) => precios[p] !== null);
}
