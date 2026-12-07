export type Currency = 'USD' | 'COP';

// Locale and decimals per currency (USD en-US with cents; COP es-CO without decimals).
const LOCALE: Readonly<Record<Currency, string>> = { USD: 'en-US', COP: 'es-CO' };
const MAX_FRACTION: Readonly<Record<Currency, number>> = { USD: 2, COP: 0 };

/**
 * Formats an amount with `Intl.NumberFormat`. Returns "Sin calcular" for non-numeric values
 * (undefined/null/NaN) so a misleading $0 is never shown while there is no data yet.
 */
export function formatCurrency(amount: number | null | undefined, currency: Currency): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 'Sin calcular';
  return new Intl.NumberFormat(LOCALE[currency], {
    style: 'currency',
    currency,
    maximumFractionDigits: MAX_FRACTION[currency],
  }).format(amount);
}

/** Formats an integer count; "—" when the value is not numeric. */
export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toLocaleString('es-CO');
}
