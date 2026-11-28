import { describe, it, expect } from 'vitest';
import { Plan } from '../features/plan/plan.model.js';
import { migrarPreciosPlan } from './migrate-precios-plan.js';

const limites = { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 };

async function planLegacy(nombre: string, periodicidad: string, precioFinalCop?: string): Promise<void> {
  await Plan.collection.insertOne({
    nombre,
    limites,
    precio: 10,
    activo: true,
    numeroVersion: 1,
    periodicidad,
    ...(precioFinalCop ? { fotografiaFinanciera: { precioFinalCop } } : {}),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

const raw = (nombre: string) => Plan.collection.findOne({ nombre });

describe('HU-BILL-01 — migrarPreciosPlan', () => {
  it('copia la fotografía al periodo del plan y elimina periodicidad', async () => {
    await planLegacy('Estándar', 'trimestral', '357000');
    await planLegacy('Sin periodo valido', 'raro', '100000');

    const r = await migrarPreciosPlan();
    expect(r.migrados).toBe(2);
    expect(r.sinPrecio).toEqual([]);

    const a = await raw('Estándar');
    expect(a?.periodicidad).toBeUndefined();
    expect(a?.precios.trimestral.toString()).toBe('357000');
    // Periodicidad desconocida → mensual
    expect((await raw('Sin periodo valido'))?.precios.mensual.toString()).toBe('100000');
  });

  it('es idempotente: la segunda corrida da 0', async () => {
    await planLegacy('Pro', 'anual', '1190000');
    expect((await migrarPreciosPlan()).migrados).toBe(1);
    expect((await migrarPreciosPlan()).migrados).toBe(0);
  });

  it('dryRun no escribe', async () => {
    await planLegacy('Seco', 'mensual', '50000');
    const r = await migrarPreciosPlan(true);
    expect(r.migrados).toBe(1);
    const doc = await raw('Seco');
    expect(doc?.periodicidad).toBe('mensual');
    expect(doc?.precios).toBeUndefined();
  });

  it('un plan sin fotografía queda sin precios y se reporta sin fallar', async () => {
    await planLegacy('Huérfano', 'mensual');
    const r = await migrarPreciosPlan();
    expect(r.sinPrecio).toEqual(['Huérfano']);
    const doc = await raw('Huérfano');
    expect(doc?.periodicidad).toBeUndefined();
    expect(doc?.precios).toBeUndefined();
  });

  it('no pisa precios que ya existen', async () => {
    await Plan.collection.insertOne({
      nombre: 'Ya tiene',
      limites,
      precio: 1,
      activo: true,
      periodicidad: 'mensual',
      precios: { anual: 999 },
      fotografiaFinanciera: { precioFinalCop: '50000' },
    });
    await migrarPreciosPlan();
    const doc = await raw('Ya tiene');
    expect(doc?.precios).toEqual({ anual: 999 });
  });
});
