// Wording of the next send-window opening (HU-CONF-01), shared by the web and the mobile app since
// MOB-11 so both say exactly the same sentence. Times are shown in the POLICY's zone, not the
// device's: it is the one the admin configured and the one that rules.

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

function dayFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = dayFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    dayFormatters.set(timeZone, f);
  }
  return f;
}

/** Civil day (`YYYY-MM-DD`) of an instant in a zone. */
function localDay(instant: Date, timeZone: string): string {
  const parts = dayFormatter(timeZone).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

/** Calendar arithmetic on a civil day (`YYYY-MM-DD`). */
function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** «hoy a las 8:00», «mañana a las 8:00» or «el lunes, 9 de nov. a las 8:00». */
export function formatOpeningTime(opening: string | Date, timeZone: string, now: Date = new Date()): string {
  const date = typeof opening === 'string' ? new Date(opening) : opening;
  const time = new Intl.DateTimeFormat('es-CO', { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);
  const day = localDay(date, timeZone);
  const today = localDay(now, timeZone);
  if (day === today) return `hoy a las ${time}`;
  if (day === addDays(today, 1)) return `mañana a las ${time}`;
  const name = new Intl.DateTimeFormat('es-CO', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(date);
  return `el ${name} a las ${time}`;
}

/** «Podrás enviar mañana a las 8:00.» — the same sentence in the banner, the toast and the dialog. */
export function formatReopening(opening: string | null, timeZone: string, now: Date = new Date()): string {
  if (!opening) return 'No hay un horario de envío abierto en las próximas dos semanas.';
  return `Podrás enviar ${formatOpeningTime(opening, timeZone, now)}.`;
}
