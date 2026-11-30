import { describe, it, expect } from 'vitest';
import { Plan } from '../plan/plan.model.js';
import { listPayablePlans } from './billing-catalog.service.js';

const limites = { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 };

describe('listPayablePlans — HU-SAAS-04', () => {
  it('orders by tier (no tier last) and returns savingsPct per period', async () => {
    await Plan.create({ nombre: 'C3', limites, precio: 0, tier: 3, precios: { mensual: '100000' } });
    await Plan.create({
      nombre: 'A1',
      limites,
      precio: 0,
      tier: 1,
      featured: true,
      precios: { mensual: '100000', anual: '1000000' },
    });
    await Plan.create({ nombre: 'Legacy', limites, precio: 0, precios: { mensual: '50000' } });
    await Plan.create({ nombre: 'B2', limites, precio: 0, tier: 2, precios: { mensual: '100000' } });

    const plans = await listPayablePlans();
    expect(plans.map((p) => p.name)).toEqual(['A1', 'B2', 'C3', 'Legacy']);
    const first = plans[0]!;
    expect(first.tier).toBe(1);
    expect(first.featured).toBe(true);
    expect(first.prices.mensual?.savingsPct).toBeNull();
    expect(first.prices.anual?.savingsPct).toBe(16);
    expect(plans[3]!.tier).toBeNull();
    expect(plans[3]!.featured).toBe(false);
  });

  it('has null savings without a monthly price and exposes no costing data', async () => {
    await Plan.create({
      nombre: 'SoloAnual',
      limites,
      precio: 99,
      costoEstimado: 5,
      tier: 1,
      precios: { anual: '1000000' },
    });
    const [plan] = await listPayablePlans();
    expect(plan!.prices.anual?.savingsPct).toBeNull();
    const keys = Object.keys(plan!);
    for (const leaked of ['costoEstimado', 'fotografiaFinanciera', 'precio', 'margen']) {
      expect(keys).not.toContain(leaked);
    }
  });
});
