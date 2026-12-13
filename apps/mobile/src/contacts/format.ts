// Dates of the contact card, in the viewer's local time (es-CO).

const shortDate = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTime = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

/** `2026-12-01T…` → «1 dic 2026». */
export function formatShortDate(iso: string): string {
  return shortDate.format(new Date(iso));
}

/** `2026-12-01T15:04…` → «1 dic, 10:04 a. m.». */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
