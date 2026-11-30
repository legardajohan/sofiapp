import { describe, it, expect } from 'vitest';
import { adminPlanToCardData } from './to-plan-card.js';
import type { IPlan } from '../types/index.js';

function makePlan(overrides: Partial<IPlan> = {}): IPlan {
  return {
    _id: 'p1',
    nombre: 'Pro',
    descripcion: 'Texto',
    limites: { usuarios: 5, administradores: 2, mensajesMes: 1000, leads: 500, campanasMes: 3 },
    perfilesPermitidos: ['a', 'b'],
    precio: 30,
    precios: { mensual: '119000', trimestral: '321300', semestral: null, anual: null },
    pagable: true,
    tier: 2,
    featured: true,
    savingsPct: { mensual: null, trimestral: 10, semestral: null, anual: null },
    activo: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('adminPlanToCardData', () => {
  it('keeps periods without price out of prices', () => {
    const data = adminPlanToCardData(makePlan());
    expect(Object.keys(data.prices)).toEqual(['mensual', 'trimestral']);
  });

  it('copies savingsPct as is and derives the monthly equivalent (none for monthly)', () => {
    const { prices } = adminPlanToCardData(makePlan());
    expect(prices.mensual).toEqual({ totalCop: '119000', monthlyEquivalentCop: null, savingsPct: null });
    expect(prices.trimestral).toEqual({
      totalCop: '321300',
      monthlyEquivalentCop: '107100.00',
      savingsPct: 10,
    });
  });

  it('counts profiles and leaves them undefined when empty or absent', () => {
    expect(adminPlanToCardData(makePlan()).capabilities.profiles).toBe(2);
    expect(adminPlanToCardData(makePlan({ perfilesPermitidos: [] })).capabilities.profiles).toBeUndefined();
    expect(adminPlanToCardData(makePlan({ perfilesPermitidos: undefined })).capabilities.profiles).toBeUndefined();
  });

  it('leaves admins undefined on a legacy plan', () => {
    const plan = makePlan({ limites: { usuarios: 5, mensajesMes: 1, leads: 1, campanasMes: 1 } });
    expect(adminPlanToCardData(plan).capabilities.admins).toBeUndefined();
  });

  it('maps identity, description and featured', () => {
    const data = adminPlanToCardData(makePlan());
    expect(data).toMatchObject({ id: 'p1', name: 'Pro', description: 'Texto', featured: true });
  });
});
