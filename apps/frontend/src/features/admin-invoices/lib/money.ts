const copExact = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * `"83949.58"` → `$ 83.949,58`. The invoice breakdown is shown to the cent because the person
 * types it into the DIAN portal; the raw string is what the copy button puts on the clipboard.
 */
export function formatCopExact(value: string): string {
  const n = Number(value);
  return Number.isFinite(n) ? copExact.format(n) : '—';
}
