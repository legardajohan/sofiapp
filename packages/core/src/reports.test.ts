import type { AdvisorActivityDTO, AdvisorRowDTO, TopProductsDTO } from '@sofiapp/shared/reports';
import { describe, expect, it } from 'vitest';
import {
  activityPoints,
  advisorTotals,
  buildActivitySeries,
  dailyAverage,
  effectiveRange,
  formatActiveTime,
  formatDayShort,
  formatHourSlot,
  formatHoursMinutes,
  peakShare,
  rangeForPreset,
  repeatedHandoffs,
  rolesPresent,
  rowInFilter,
  rowsForRole,
  rowsWithFigures,
  sectionsByRole,
  sortAdvisorRows,
  topProductRows,
} from './reports.js';

function row(overrides: Partial<AdvisorRowDTO>): AdvisorRowDTO {
  return {
    asesorId: 'a',
    nombre: 'Ana',
    activo: true,
    rolEmpresa: 'asesor',
    coordinadorId: null,
    esPrincipal: false,
    conversacionesAtendidas: 0,
    asignadasActivas: 0,
    ventas: 0,
    tasaCierre: 0,
    segundosActivos: 0,
    ...overrides,
  };
}

const COORD = '0123456789abcdef01234567';

const ROWS = [
  row({ asesorId: 'a', nombre: 'Ana', conversacionesAtendidas: 10, ventas: 2, coordinadorId: COORD }),
  row({ asesorId: 'b', nombre: 'Beto', conversacionesAtendidas: 30, ventas: 3 }),
  row({ asesorId: 'c', nombre: 'Carla', rolEmpresa: 'coordinador', conversacionesAtendidas: 5 }),
  row({ asesorId: 'd', nombre: 'Dora', rolEmpresa: 'administrador', esPrincipal: true }),
];

describe('period', () => {
  const today = new Date(2026, 11, 14);

  it('gives the web presets', () => {
    expect(rangeForPreset('7d', today)).toEqual({ desde: '2026-12-08', hasta: '2026-12-14' });
    expect(rangeForPreset('30d', today)).toEqual({ desde: '2026-11-15', hasta: '2026-12-14' });
    expect(rangeForPreset('mes', today)).toEqual({ desde: '2026-12-01', hasta: '2026-12-14' });
    expect(rangeForPreset('personalizado', today)).toEqual({});
  });

  it('never sends an inverted custom range', () => {
    expect(effectiveRange('personalizado', '2026-12-10', '2026-12-01', today)).toEqual({ range: {}, inverted: true });
    expect(effectiveRange('personalizado', '2026-12-01', '', today)).toEqual({
      range: { desde: '2026-12-01' },
      inverted: false,
    });
    expect(effectiveRange('7d', 'x', 'y', today).range.hasta).toBe('2026-12-14');
  });
});

describe('formats', () => {
  it('words active time and hours', () => {
    expect(formatActiveTime(45_000)).toBe('12 h 30 min');
    expect(formatActiveTime(2_700)).toBe('45 min');
    expect(formatActiveTime(20)).toBe('menos de 1 min');
    expect(formatActiveTime(0)).toBe('0 min');
    expect(formatHoursMinutes(45_000)).toBe('12:30');
    expect(formatHourSlot(23)).toBe('23:00–00:00');
    expect(formatDayShort('2026-09-22')).toMatch(/^22 (de )?sept/);
  });
});

describe('productivity', () => {
  it('sorts by a figure with ties by name, and by name', () => {
    expect(sortAdvisorRows(ROWS, 'conversacionesAtendidas', 'desc').map((r) => r.asesorId)).toEqual(['b', 'a', 'c', 'd']);
    expect(sortAdvisorRows(ROWS, 'nombre', 'desc')[0]?.nombre).toBe('Dora');
  });

  it('filters by role, team and person with the backend rule', () => {
    expect(ROWS.filter((r) => rowInFilter(r, { group: 'rol:asesor', person: undefined })).map((r) => r.asesorId)).toEqual([
      'a',
      'b',
    ]);
    expect(ROWS.filter((r) => rowInFilter(r, { group: `equipo:${COORD}`, person: undefined })).map((r) => r.asesorId)).toEqual(['a']);
    expect(ROWS.filter((r) => rowInFilter(r, { group: 'rol:asesor', person: 'b' })).map((r) => r.asesorId)).toEqual(['b']);
    expect(ROWS.filter((r) => rowInFilter(r, undefined))).toHaveLength(4);
  });

  it('adds up the visible rows', () => {
    const totals = advisorTotals(ROWS.slice(0, 2));
    expect(totals).toMatchObject({ asesores: 2, conversacionesAtendidas: 40, ventas: 5 });
    expect(totals.tasaCierre).toBeCloseTo(0.125);
    expect(advisorTotals([]).tasaCierre).toBe(0);
  });

  it('splits by role and charts only people with figures', () => {
    expect(sectionsByRole(ROWS).map((s) => s.label)).toEqual(['Asesores', 'Coordinadores', 'Administradores']);
    const charted = rowsWithFigures(ROWS);
    expect(rolesPresent(charted)).toEqual(['asesor', 'coordinador']);
    expect(rowsForRole(charted, 'asesor')).toHaveLength(2);
    expect(rowsForRole(charted, 'todos')).toHaveLength(3);
  });
});

describe('active time series', () => {
  const people = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
  const activity: AdvisorActivityDTO = {
    generadoAt: '',
    rango: { desde: '', hasta: '' },
    granularidad: 'dia',
    timezone: 'America/Bogota',
    asesores: people.map((id) => ({ asesorId: id, nombre: id.toUpperCase(), totalSegundos: 1, rolEmpresa: 'asesor', coordinadorId: null, esPrincipal: false })),
    periodos: [{ periodo: '2026-12-01', totalSegundos: 0, porAsesor: [{ asesorId: 'p1', segundos: 60 }, { asesorId: 'p6', segundos: 30 }, { asesorId: 'p7', segundos: 30 }] }],
  };

  it('gives five people a color and groups the rest', () => {
    const series = buildActivitySeries(activity);
    expect(series).toHaveLength(6);
    expect(series[5]).toMatchObject({ key: 'otros', label: 'Otros (2)', color: 'others' });
    expect(activityPoints(activity, series)[0]?.values).toMatchObject({ a0: 60, otros: 60 });
  });

  it('keeps the color of a picked person', () => {
    expect(buildActivitySeries(activity, 'p7')).toEqual([{ key: 'otros', label: 'P7', color: 'others', ids: ['p7'] }]);
    expect(buildActivitySeries(activity, 'nobody')).toEqual([]);
  });
});

describe('top products, handoff and peak hours', () => {
  it('appends «Resto» and «Otros temas» with their label', () => {
    const report: TopProductsDTO = {
      generadoAt: '',
      rango: { desde: '', hasta: '' },
      catalogoDisponible: true,
      totalConsultas: 100,
      clasificadas: 90,
      sinClasificar: 10,
      ranking: [{ clave: 'x', nombre: 'Curso', enCatalogo: true, conversaciones: 50, share: 0.5556 }],
      otros: { conversaciones: 10, share: 0.1111 },
      restantes: { productos: 3, conversaciones: 30, share: 0.3333 },
    };
    const rows = topProductRows(report);
    expect(rows.map((r) => r.kind)).toEqual(['producto', 'resto', 'otros']);
    expect(rows[1]?.nombre).toBe('Resto de productos (3)');
    expect(rows[0]?.label).toMatch(/^50 \(55,6\s?%\)$/);
  });

  it('computes the small figures', () => {
    expect(repeatedHandoffs({ handoffsRegistrados: 12, transferidas: 10 })).toBe(2);
    expect(dailyAverage({ totales: { mensajes: 0, entrantes: 70, salientes: 0 }, porDia: Array(7).fill({}) })).toBe(10);
    expect(peakShare({ totales: { mensajes: 0, entrantes: 0, salientes: 0 }, pico: null })).toBeNull();
  });
});
