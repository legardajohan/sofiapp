/**
 * Agenda dates of reminders (HU-PDF-01 A1). A reminder is scheduled as a **civil day**
 * (`YYYY-MM-DD`) and, optionally, a clock time (`HH:mm`), both in the local time of whoever
 * schedules it. These functions are pure: they take `now` so they can be tested without freezing
 * the clock.
 */

/** IANA time zone of the device, so the API reads days on the same clock as the user. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Bogota';
}

/** A local date as civil day `YYYY-MM-DD`, without going through UTC (which could change the day). */
export function toCivilDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** `YYYY-MM-DD` → local `Date` at midnight. */
export function fromCivilDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/**
 * Is it past due? With a time, when that minute arrives; without one ("all day"), when the day
 * ends. Only a visual signal: an overdue reminder stays open until someone closes it.
 */
export function isOverdue(day: string, time: string | null, now: Date = new Date()): boolean {
  if (!time) return day < toCivilDay(now);
  const [h, min] = time.split(':').map(Number) as [number, number];
  const limit = fromCivilDay(day);
  limit.setHours(h, min, 0, 0);
  return limit.getTime() < now.getTime();
}

/** «Hoy», «Mañana», «Ayer» or «15 oct» (with the year when it is not the current one). */
export function dayLabel(day: string, now: Date = new Date()): string {
  const today = toCivilDay(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (day === today) return 'Hoy';
  if (day === toCivilDay(tomorrow)) return 'Mañana';
  if (day === toCivilDay(yesterday)) return 'Ayer';

  const date = fromCivilDay(day);
  return date.toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** «Hoy · 09:30» or «15 oct · Todo el día». */
export function scheduleLabel(day: string, time: string | null, now: Date = new Date()): string {
  return `${dayLabel(day, now)} · ${time ?? 'Todo el día'}`;
}
