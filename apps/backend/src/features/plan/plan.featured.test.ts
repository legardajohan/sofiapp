import { describe, it, expect, vi } from 'vitest';
import { Plan } from './plan.model.js';
import { createPlan, updatePlan } from './plan.service.js';

const limites = { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 };

const featuredNames = async (): Promise<string[]> =>
  (await Plan.find({ featured: true }).lean()).map((p) => p.nombre).sort();

describe('only one featured plan (ADR 0024 §2)', () => {
  it('creating B featured un-features A', async () => {
    await createPlan({ nombre: 'FeatA', limites, precio: 0, tier: 1, featured: true });
    await createPlan({ nombre: 'FeatB', limites, precio: 0, tier: 2, featured: true });
    expect(await featuredNames()).toEqual(['FeatB']);
  });

  it('PATCH featured true moves the mark, false clears it', async () => {
    const a = await createPlan({ nombre: 'MoveA', limites, precio: 0, tier: 1, featured: true });
    const b = await createPlan({ nombre: 'MoveB', limites, precio: 0, tier: 2, featured: true });
    expect(await featuredNames()).toEqual(['MoveB']);

    await updatePlan(a._id, { featured: true });
    expect(await featuredNames()).toEqual(['MoveA']);

    await updatePlan(a._id, { featured: false });
    expect(await featuredNames()).toEqual([]);
    expect((await Plan.findById(b._id).lean())?.featured).toBe(false);
  });

  it('the partial unique index rejects two featured plans written directly', async () => {
    await Plan.init();
    await Plan.create({ nombre: 'IdxA', limites, precio: 0, tier: 1, featured: true });
    await expect(
      Plan.create({ nombre: 'IdxB', limites, precio: 0, tier: 2, featured: true }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('maps a featured index collision to 409', async () => {
    const collision = Object.assign(new Error('E11000'), { code: 11000, keyPattern: { featured: 1 } });
    const spy = vi.spyOn(Plan, 'updateMany').mockImplementationOnce(() => {
      throw collision;
    });
    await expect(
      createPlan({ nombre: 'Racer', limites, precio: 0, tier: 1, featured: true }),
    ).rejects.toMatchObject({ statusCode: 409 });
    spy.mockRestore();
  });
});
