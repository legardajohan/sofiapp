import { describe, expect, it } from 'vitest';
import { formatOpeningTime, formatReopening } from './send-window-format.js';

const ZONE = 'America/Bogota';
// 2026-12-12 10:00 in Bogotá (UTC−5).
const NOW = new Date('2026-12-12T15:00:00Z');

describe('formatOpeningTime', () => {
  it('says "hoy" for an opening later the same local day', () => {
    expect(formatOpeningTime('2026-12-12T22:00:00Z', ZONE, NOW)).toMatch(/^hoy a las 5:00/);
  });

  it('says "mañana" for the next local day', () => {
    expect(formatOpeningTime('2026-12-13T13:00:00Z', ZONE, NOW)).toMatch(/^mañana a las 8:00/);
  });

  it('names the weekday further away', () => {
    expect(formatOpeningTime('2026-12-15T13:00:00Z', ZONE, NOW)).toMatch(/^el martes, 15 de dic\.? a las 8:00/);
  });

  it('uses the policy zone, not UTC: 02:00Z is still "hoy" in Bogotá', () => {
    expect(formatOpeningTime('2026-12-13T02:00:00Z', ZONE, NOW)).toMatch(/^hoy a las 9:00/);
  });
});

describe('formatReopening', () => {
  it('wraps the opening in the full sentence', () => {
    expect(formatReopening('2026-12-13T13:00:00Z', ZONE, NOW)).toMatch(/^Podrás enviar mañana a las 8:00.*\.$/);
  });

  it('explains when there is no opening in the horizon', () => {
    expect(formatReopening(null, ZONE, NOW)).toBe('No hay un horario de envío abierto en las próximas dos semanas.');
  });
});
