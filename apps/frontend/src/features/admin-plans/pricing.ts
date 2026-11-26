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

/**
 * Ahorro implícito de cada periodo frente a pagar el mensual los mismos meses, en % entero.
 * Solo informativo (no se guarda). Sin precio mensual no hay referencia → `{}`. Solo incluye los
 * periodos con ahorro real (> 0 %).
 */
export function ahorroVsMensual(precios: PreciosPlan): Partial<Record<PeriodoCobro, number>> {
  const mensual = precios.mensual === null ? null : aCentavos(precios.mensual);
  if (mensual === null || mensual === 0n) return {};

  const out: Partial<Record<PeriodoCobro, number>> = {};
  for (const periodo of PERIODOS_COBRO) {
    if (periodo === 'mensual') continue;
    const valor = precios[periodo];
    const centavos = valor === null ? null : aCentavos(valor);
    if (centavos === null) continue;
    const base = mensual * BigInt(MESES_POR_PERIODO[periodo]);
    if (centavos >= base) continue;
    // Redondeo half-up a entero: (diferencia × 100 + base/2) / base.
    const pct = Number(((base - centavos) * 100n + base / 2n) / base);
    if (pct > 0) out[periodo] = pct;
  }
  return out;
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
