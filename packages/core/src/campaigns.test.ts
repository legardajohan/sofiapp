import { describe, expect, it } from 'vitest';
import { CAMPAIGN_STATES } from '@sofiapp/shared/campaigns';
import {
  campaignActions,
  campaignProgress,
  describeAudience,
  formatResolvedRange,
  formatRate,
  hasResults,
  isBeforeMeasurement,
  liveResults,
  percentage,
} from './campaigns.js';

describe('campaignActions', () => {
  it('offers only what applies to each state', () => {
    const offered = Object.fromEntries(
      CAMPAIGN_STATES.map((state) => [
        state,
        Object.entries(campaignActions(state))
          .filter(([, on]) => on)
          .map(([action]) => action),
      ]),
    );
    expect(offered).toEqual({
      borrador: [],
      programada: ['cancel', 'reschedule'],
      en_curso: ['pause', 'cancel'],
      pausada: ['resume', 'cancel'],
      completada: [],
      cancelada: [],
      fallida: [],
    });
  });
});

describe('campaignProgress', () => {
  it('counts sent, failed and skipped as processed', () => {
    expect(campaignProgress({ destinatarios: 200, enviados: 90, entregados: 80, fallidos: 6, omitidos: 4 })).toEqual({
      processed: 100,
      percent: 50,
      pending: 100,
    });
  });

  it('is 0 % without recipients', () => {
    expect(campaignProgress({ destinatarios: 0, enviados: 0, entregados: 0, fallidos: 0, omitidos: 0 }).percent).toBe(0);
  });
});

describe('rates and results', () => {
  it('formats a rate, and a dash without a base', () => {
    expect(formatRate(null)).toBe('—');
    expect(formatRate(0.5).replace(/\s/g, ' ')).toMatch(/^50\s?%$/);
  });

  it('caps a percentage at 100', () => {
    expect(percentage(3, 2)).toBe(100);
  });

  it('has no results before anything went out', () => {
    expect(hasResults('borrador')).toBe(false);
    expect(hasResults('programada')).toBe(false);
    expect(hasResults('completada')).toBe(true);
  });

  it('results stay live while sending and within the conversion window', () => {
    const now = Date.parse('2026-12-14T12:00:00Z');
    expect(liveResults({ estado: 'pausada', iniciadaAt: null }, 7, now)).toBe(true);
    expect(liveResults({ estado: 'completada', iniciadaAt: '2026-12-10T12:00:00Z' }, 7, now)).toBe(true);
    expect(liveResults({ estado: 'completada', iniciadaAt: '2026-11-01T12:00:00Z' }, 7, now)).toBe(false);
  });

  it('flags campaigns launched before measurement started', () => {
    expect(isBeforeMeasurement({ iniciadaAt: '2026-09-01T12:00:00Z' })).toBe(true);
    expect(isBeforeMeasurement({ iniciadaAt: '2026-11-01T12:00:00Z' })).toBe(false);
  });
});

describe('audience', () => {
  it('says where the audience came from', () => {
    const base = { desde: null, hasta: null, zonaHoraria: null };
    expect(describeAudience({ ...base, tipo: 'segmento', rango: null })).toBe('Por filtros de contacto');
    expect(describeAudience({ ...base, tipo: 'mensajes_recientes', rango: '3d' })).toBe('Mensajes enviados en los últimos 3 días');
    expect(describeAudience({ ...base, tipo: 'mensajes_recientes', rango: 'custom' })).toBe(
      'Mensajes enviados en un rango personalizado',
    );
  });

  it('words the resolved range in the given zone', () => {
    expect(formatResolvedRange('2026-10-28T13:14:00Z', '2026-10-31T13:14:00Z', 'America/Bogota')).toMatch(
      /^Del 28 oct.*08:14 al 31 oct.*08:14$/,
    );
  });
});
