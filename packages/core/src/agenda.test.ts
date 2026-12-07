import { describe, it, expect } from 'vitest';
import { dayLabel, isOverdue, scheduleLabel, toCivilDay } from './agenda.js';

// Wednesday, October 15, 2026, 10:00 local time.
const NOW = new Date(2026, 9, 15, 10, 0);

describe('agenda (HU-PDF-01 A1)', () => {
  it('formats the local civil day without going through UTC', () => {
    expect(toCivilDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('names today, tomorrow and yesterday; the rest with a short date', () => {
    expect(dayLabel('2026-10-15', NOW)).toBe('Hoy');
    expect(dayLabel('2026-10-16', NOW)).toBe('Mañana');
    expect(dayLabel('2026-10-14', NOW)).toBe('Ayer');
    expect(dayLabel('2026-10-20', NOW)).toMatch(/20 oct/);
    expect(dayLabel('2027-01-02', NOW)).toMatch(/2027/);
  });

  it('says «Todo el día» when there is no time', () => {
    expect(scheduleLabel('2026-10-15', null, NOW)).toBe('Hoy · Todo el día');
    expect(scheduleLabel('2026-10-15', '16:00', NOW)).toBe('Hoy · 16:00');
  });

  it('with a time it is due at that minute; without one, when the day ends', () => {
    expect(isOverdue('2026-10-15', '09:59', NOW)).toBe(true);
    expect(isOverdue('2026-10-15', '10:01', NOW)).toBe(false);
    expect(isOverdue('2026-10-15', null, NOW)).toBe(false);
    expect(isOverdue('2026-10-14', null, NOW)).toBe(true);
  });
});
