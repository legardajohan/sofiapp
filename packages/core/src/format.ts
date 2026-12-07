/**
 * Number and time formats for reports and dashboards (es-CO). Shared by HU-SAAS-03 and HU-REP-01.
 * Formatters are created once: `Intl.NumberFormat` is expensive to build per cell.
 */

const integer = new Intl.NumberFormat('es-CO');
const percent = new Intl.NumberFormat('es-CO', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatInteger(n: number): string {
  return integer.format(n);
}

/** `0.159` → `15,9 %`. */
export function formatPercent(fraction: number): string {
  return percent.format(fraction);
}

const shortTime = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' });

/** Instant (ms or ISO) → `10:42 a. m.`, in the viewer's local time. */
export function formatShortTime(instant: number | string): string {
  return shortTime.format(new Date(instant));
}
