import { describe, it, expect } from 'vitest';
import { Plan } from '../features/plan/plan.model.js';
import { migratePlanCatalog } from './migrate-plan-catalog.js';

const limites = { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 };

async function legacy(nombre: string, extra: Record<string, unknown> = {}): Promise<void> {
  await Plan.collection.insertOne({
    nombre,
    limites,
    precio: 0,
    activo: true,
    numeroVersion: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...extra,
  });
}

const snapshot = async (): Promise<unknown[]> =>
  Plan.collection
    .find({}, { projection: { updatedAt: 0, createdAt: 0 } })
    .sort({ nombre: 1 })
    .toArray();

async function seedLegacy(): Promise<void> {
  await legacy('Básico');
  await legacy('Estándar');
  await legacy('Pro');
}

describe('migratePlanCatalog — HU-SAAS-04', () => {
  it('moves a legacy catalog to the new one', async () => {
    await seedLegacy();
    const report = await migratePlanCatalog({ dryRun: false });

    const get = (n: string) => Plan.collection.findOne({ nombre: n });
    expect((await get('Pro (anterior)'))?.tier).toBe(3);
    expect((await get('Básico'))?.tier).toBe(1);
    expect((await get('Estándar'))?.tier).toBe(2);
    for (const [name, tier] of [
      ['Starter', 1],
      ['Pro', 2],
      ['Enterprise', 3],
    ] as const) {
      const doc = await get(name);
      expect(doc?.tier).toBe(tier);
      expect(doc?.activo).toBe(false);
      expect(doc?.precios).toBeUndefined();
    }
    expect((await get('Pro'))?.featured).toBe(true);
    expect(await Plan.collection.countDocuments({ featured: true })).toBe(1);
    expect(report.renamedLegacyPro).toBe(true);
    expect(report.created).toEqual(['Starter', 'Pro', 'Enterprise']);
    expect(report.featured).toBe('Pro');
    expect(report.withoutTier).toEqual([]);
  });

  it('is idempotent: the second run changes nothing', async () => {
    await seedLegacy();
    await migratePlanCatalog({ dryRun: false });
    const after1 = await snapshot();
    const second = await migratePlanCatalog({ dryRun: false });
    expect(await snapshot()).toEqual(after1);
    expect(second).toEqual({
      renamedLegacyPro: false,
      tiersAssigned: [],
      created: [],
      featured: null,
      withoutTier: [],
    });
  });

  it('dry run returns the same report as the real run and writes nothing', async () => {
    await seedLegacy();
    const before = await snapshot();
    const dry = await migratePlanCatalog({ dryRun: true });
    expect(await snapshot()).toEqual(before);
    const real = await migratePlanCatalog({ dryRun: false });
    expect(dry).toEqual(real);
  });

  it('does not override a featured plan chosen by the superadmin', async () => {
    await legacy('Estándar', { featured: true });
    const report = await migratePlanCatalog({ dryRun: false });
    expect(report.featured).toBeNull();
    const featured = await Plan.collection.find({ featured: true }).toArray();
    expect(featured.map((p) => p.nombre)).toEqual(['Estándar']);
  });

  it('never overwrites an existing tier and reports unknown legacy plans without tier', async () => {
    await legacy('Básico', { tier: 5 });
    await legacy('Custom');
    const report = await migratePlanCatalog({ dryRun: false });
    expect((await Plan.collection.findOne({ nombre: 'Básico' }))?.tier).toBe(5);
    expect((await Plan.collection.findOne({ nombre: 'Custom' }))?.tier).toBeUndefined();
    expect(report.withoutTier).toEqual(['Custom']);
  });

  it('aborts without writing when the renamed Pro and a tier-less Pro coexist', async () => {
    await legacy('Pro (anterior)', { tier: 3 });
    await legacy('Pro');
    await legacy('Básico');
    const before = await snapshot();
    await expect(migratePlanCatalog({ dryRun: false })).rejects.toThrow(/Collision/);
    await expect(migratePlanCatalog({ dryRun: true })).rejects.toThrow(/Collision/);
    expect(await snapshot()).toEqual(before);
  });
});
