import { describe, it, expect } from 'vitest';
import { Plan } from '../features/plan/plan.model.js';
import { seedPlans } from './seed-plans.js';

const limites = { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 };

describe('seedPlans — HU-SAAS-04', () => {
  it('seeds Starter, Pro (featured) and Enterprise on an empty catalog', async () => {
    await seedPlans();
    const plans = await Plan.find().sort({ tier: 1 }).lean();
    expect(plans.map((p) => [p.nombre, p.tier, p.featured, p.activo])).toEqual([
      ['Starter', 1, false, false],
      ['Pro', 2, true, false],
      ['Enterprise', 3, false, false],
    ]);
  });

  it('writes nothing when there are plans and never creates a tier-less Pro', async () => {
    await Plan.create({ nombre: 'Existing', limites, precio: 0, tier: 1 });
    await seedPlans();
    expect(await Plan.countDocuments()).toBe(1);
    expect(await Plan.countDocuments({ nombre: 'Pro' })).toBe(0);
  });
});
