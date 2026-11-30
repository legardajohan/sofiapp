import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { createPlan, updatePlan, listPlans } from './plan.service.js';
import { createPlanSchema, updatePlanSchema } from './plan.validation.js';

const limites = { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 };
const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CSRF = 'test-csrf-token';
const superadmin = (): string =>
  jwt.sign(
    { sub: '507f1f77bcf86cd799439011', tenantId: null, email: 's@s.com', nombre: 'S', rol: 'superadmin', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
const mut = (t: string) => ({ Cookie: [`token=${t}`, `csrfToken=${CSRF}`], 'X-CSRF-Token': CSRF });

describe('HU-BILL-01 — precios COP por periodo del plan', () => {
  it('crea con precios, responde los 4 periodos (string o null) y es pagable', async () => {
    const plan = await createPlan({
      nombre: 'Con precios',
      tier: 1,
      limites,
      precio: 10,
      precios: { mensual: '119000', anual: '1190000.50' },
    });
    expect(plan.precios).toEqual({
      mensual: '119000',
      trimestral: null,
      semestral: null,
      anual: '1190000.50',
    });
    expect(plan.pagable).toBe(true);
    expect(plan).not.toHaveProperty('periodicidad');
  });

  it('activo sin precios → pagable false; inactivo con precios → pagable false', async () => {
    const sin = await createPlan({ nombre: 'Sin precios', limites, precio: 0, tier: 1 });
    const inactivo = await createPlan({
      nombre: 'Inactivo',
      tier: 1,
      limites,
      precio: 0,
      activo: false,
      precios: { mensual: '50000' },
    });
    expect(sin.pagable).toBe(false);
    expect(sin.precios).toEqual({ mensual: null, trimestral: null, semestral: null, anual: null });
    expect(inactivo.pagable).toBe(false);
  });

  it('update fija un precio y null lo borra', async () => {
    const plan = await createPlan({ nombre: 'Editable', limites, precio: 0, tier: 1, precios: { mensual: '1000' } });
    const a = await updatePlan(plan._id, { precios: { trimestral: '2500', mensual: null } });
    expect(a.precios.mensual).toBeNull();
    expect(a.precios.trimestral).toBe('2500');
    const [listado] = await listPlans();
    expect(listado?.precios.trimestral).toBe('2500');
  });

  describe('validación (ADR 0005)', () => {
    const base = { nombre: "Plan", limites, precio: 0, tier: 1 };
    const ok = (precios: unknown) => createPlanSchema.safeParse({ body: { ...base, precios } }).success;

    it('acepta decimales válidos', () => {
      expect(ok({ mensual: '119000', anual: '10.5' })).toBe(true);
    });
    it('rechaza negativo, cero, "abc", número JSON y clave desconocida', () => {
      expect(ok({ mensual: '-5' })).toBe(false);
      expect(ok({ mensual: '0' })).toBe(false);
      expect(ok({ mensual: 'abc' })).toBe(false);
      expect(ok({ mensual: 119000 })).toBe(false);
      expect(ok({ bimestral: '1000' })).toBe(false);
    });
    it('update acepta null para borrar, pero no en create', () => {
      expect(updatePlanSchema.safeParse({ params: { id: '507f1f77bcf86cd799439011' }, body: { precios: { mensual: null } } }).success).toBe(true);
      expect(ok({ mensual: null })).toBe(false);
    });
  });

  it('POST con un precio inválido → 400 por HTTP', async () => {
    const res = await request(app)
      .post('/api/admin/plans')
      .set(mut(superadmin()))
      .send({ nombre: 'Malo', limites, precio: 1, tier: 1, precios: { mensual: -1 } });
    expect(res.status).toBe(400);
  });
});
