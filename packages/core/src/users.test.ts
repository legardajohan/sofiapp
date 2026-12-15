import { describe, expect, it } from 'vitest';
import {
  coordinatorScopeFilter,
  dependenciesSummary,
  flowsNotice,
  isSeatFull,
  isSeatMetric,
  retireNeeds,
  rowActions,
  SEAT_LIMIT_MESSAGE,
  seatLabel,
  seatLimitMessage,
  userSectionsByRole,
  type IManagedUserLike,
} from './users.js';

const ALL = { editar: true, contrasena: true, estado: true, eliminar: true };
const NONE = { editar: false, contrasena: false, estado: false, eliminar: false };

function user(over: Partial<IManagedUserLike> & { id: string }): IManagedUserLike {
  return { nombre: over.id, activo: true, rolEmpresa: 'asesor', esPrincipal: false, ...over };
}

describe('seatLabel', () => {
  it('shows used of limit', () => {
    expect(seatLabel('usuarios', { usado: 3, limite: 5 })).toBe('Usuarios activos: 3 de 5');
    expect(seatLabel('administradores', { usado: 1, limite: 2 })).toBe('Administradores: 1 de 2');
  });

  it('shows only the count without a limit, and never speaks about a plan', () => {
    const label = seatLabel('usuarios', { usado: 7, limite: null });
    expect(label).toBe('Usuarios activos: 7');
    expect(label.toLowerCase()).not.toContain('plan');
  });
});

describe('isSeatFull', () => {
  it('is full at or over the limit and never without one', () => {
    expect(isSeatFull({ usado: 5, limite: 5 })).toBe(true);
    expect(isSeatFull({ usado: 4, limite: 5 })).toBe(false);
    expect(isSeatFull({ usado: 99, limite: null })).toBe(false);
  });
});

describe('seat limit message', () => {
  it('is neutral: how to free a seat, no plan or upgrade', () => {
    for (const text of Object.values(SEAT_LIMIT_MESSAGE)) {
      expect(text.toLowerCase()).not.toMatch(/plan|ampl|pag|precio|suscrip/);
    }
    expect(seatLimitMessage('usuarios')).toContain('límite de usuarios activos');
  });

  it('recognizes only the seat metrics', () => {
    expect(isSeatMetric('usuarios')).toBe(true);
    expect(isSeatMetric('administradores')).toBe(true);
    expect(isSeatMetric('mensajesIa')).toBe(false);
    expect(isSeatMetric(undefined)).toBe(false);
  });
});

describe('userSectionsByRole', () => {
  it('orders roles, puts the principal first and inactive users last in their own role', () => {
    const sections = userSectionsByRole([
      user({ id: 'Zoe', rolEmpresa: 'asesor', activo: false }),
      user({ id: 'Ana', rolEmpresa: 'asesor' }),
      user({ id: 'Beto', rolEmpresa: 'administrador' }),
      user({ id: 'Ximena', rolEmpresa: 'administrador', esPrincipal: true }),
      user({ id: 'Carla', rolEmpresa: 'coordinador' }),
    ]);
    expect(sections.map((s) => s.label)).toEqual(['Administradores', 'Coordinadores', 'Asesores']);
    expect(sections[0]?.users.map((u) => u.id)).toEqual(['Ximena', 'Beto']);
    expect(sections[2]?.users.map((u) => u.id)).toEqual(['Ana', 'Zoe']);
  });

  it('drops empty sections', () => {
    expect(userSectionsByRole([user({ id: 'Ana' })]).map((s) => s.key)).toEqual(['asesor']);
  });
});

describe('rowActions', () => {
  it('maps every allowed action, and estado follows the current state', () => {
    expect(rowActions({ activo: true, acciones: ALL })).toEqual([
      'edit',
      'changeRole',
      'resetPassword',
      'deactivate',
      'delete',
    ]);
    expect(rowActions({ activo: false, acciones: { ...NONE, estado: true } })).toEqual(['reactivate']);
  });

  it('offers nothing without acciones or with all false (e.g. the principal)', () => {
    expect(rowActions({ activo: true })).toEqual([]);
    expect(rowActions({ activo: true, acciones: NONE })).toEqual([]);
  });

  it('never adds what the backend denied', () => {
    expect(rowActions({ activo: true, acciones: { ...ALL, estado: false, eliminar: false } })).toEqual([
      'edit',
      'changeRole',
      'resetPassword',
    ]);
  });
});

describe('coordinatorScopeFilter', () => {
  it('maps the coordinator scope to coordinadorId', () => {
    expect(coordinatorScopeFilter('all', 'me')).toEqual({});
    expect(coordinatorScopeFilter('mine', 'me')).toEqual({ coordinadorId: 'me' });
    expect(coordinatorScopeFilter('unassigned', 'me')).toEqual({ coordinadorId: 'ninguno' });
  });
});

describe('dependencies', () => {
  it('says what must be resolved', () => {
    expect(retireNeeds({ asignadas: 2, flujos: 0, asesores: 0 })).toEqual({ conversations: true, team: false });
    expect(retireNeeds({ asignadas: 0, flujos: 3, asesores: 1 })).toEqual({ conversations: false, team: true });
  });

  it('summarizes counts with singular and plural', () => {
    expect(dependenciesSummary({ asignadas: 1, flujos: 0, asesores: 2 })).toEqual([
      '1 conversación asignada',
      '2 asesores a cargo',
    ]);
    expect(flowsNotice(0)).toBeNull();
    expect(flowsNotice(1)).toContain('1 flujo.');
  });
});
