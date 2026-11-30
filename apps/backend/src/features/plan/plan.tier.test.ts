import { describe, it, expect } from 'vitest';
import { Plan } from './plan.model.js';
import { createPlan, listPlans } from './plan.service.js';

const limites = { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 };

describe('plan.service — HU-SAAS-04 tier, featured, savingsPct', () => {
  it('createPlan returns tier, featured and savingsPct for the 4 periods', async () => {
    const plan = await createPlan({
      nombre: 'Ahorro',
      limites,
      precio: 0,
      tier: 2,
      precios: { mensual: '100000', anual: '1000000' },
    });
    expect(plan.tier).toBe(2);
    expect(plan.featured).toBe(false);
    expect(plan.savingsPct).toEqual({ mensual: null, trimestral: null, semestral: null, anual: 16 });
  });

  it('listPlans orders by tier, plans without tier last, ties by name', async () => {
    await Plan.create({ nombre: 'Zeta', limites, precio: 0, tier: 1 });
    await Plan.create({ nombre: 'Alfa', limites, precio: 0, tier: 1 });
    await Plan.create({ nombre: 'Sin tier', limites, precio: 0 });
    await Plan.create({ nombre: 'Medio', limites, precio: 0, tier: 2 });

    const names = (await listPlans()).map((p) => p.nombre);
    expect(names).toEqual(['Alfa', 'Zeta', 'Medio', 'Sin tier']);
  });
});
