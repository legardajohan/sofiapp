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
    const plan = await createPlan({ nombre: 'Editable', limites, precio: 0, tier: 1, precios: { mensual: '10000' } });
    const a = await updatePlan(plan._id, { precios: { trimestral: '25000', mensual: null } });
    expect(a.precios.mensual).toBeNull();
    expect(a.precios.trimestral).toBe('25000');
    const [listado] = await listPlans();
    expect(listado?.precios.trimestral).toBe('25000');
  });

  describe('validación (ADR 0005)', () => {
    const base = { nombre: "Plan", limites, precio: 0, tier: 1 };
    const ok = (precios: unknown) => createPlanSchema.safeParse({ body: { ...base, precios } }).success;

    it('acepta decimales válidos', () => {
      expect(ok({ mensual: '119000', anual: '10000.5' })).toBe(true);
    });
    it('rechaza negativo, cero, "abc", número JSON y clave desconocida', () => {
      expect(ok({ mensual: '-5' })).toBe(false);
      expect(ok({ mensual: '0' })).toBe(false);
      expect(ok({ mensual: 'abc' })).toBe(false);
      expect(ok({ mensual: 119000 })).toBe(false);
      expect(ok({ bimestral: '10000' })).toBe(false);
    });
    it('update acepta null para borrar, pero no en create', () => {
      expect(updatePlanSchema.safeParse({ params: { id: '507f1f77bcf86cd799439011' }, body: { precios: { mensual: null } } }).success).toBe(true);
      expect(ok({ mensual: null })).toBe(false);
    });
  });

  describe('HU-SAAS-06 — minimum price per period (CA 6)', () => {
    const MSG = 'El precio mínimo por periodo es $10.000 COP (IVA incluido).';
    const planBody = { nombre: 'Minimo', limites, precio: 1, tier: 1 };

    it('POST: 9999.99 and 49 -> 400 with the message and the period path; 10000 -> 201', async () => {
      for (const v of ['9999.99', '49']) {
        const res = await request(app)
          .post('/api/admin/plans')
          .set(mut(superadmin()))
          .send({ ...planBody, precios: { semestral: v } });
        expect(res.status).toBe(400);
        expect(JSON.stringify(res.body)).toContain(MSG);
        expect(JSON.stringify(res.body)).toContain('semestral');
      }
      const ok = await request(app)
        .post('/api/admin/plans')
        .set(mut(superadmin()))
        .send({ ...planBody, precios: { mensual: '10000' } });
      expect(ok.status).toBe(201);
    });

    it('PATCH: below the floor -> 400, 10000 -> 200, null deletes, omitting precios is untouched', async () => {
      const plan = await createPlan({ nombre: 'Legacy', limites, precio: 0, tier: 1, precios: { mensual: '49' } });
      const url = `/api/admin/plans/${plan._id}`;
      const patch = (body: Record<string, unknown>): request.Test =>
        request(app).patch(url).set(mut(superadmin())).send(body);

      expect((await patch({ precios: { mensual: '9999.99' } })).status).toBe(400);
      expect((await patch({ descripcion: 'sin tocar precios' })).status).toBe(200);
      expect((await patch({ precios: { mensual: '10000' } })).status).toBe(200);
      const cleared = await patch({ precios: { mensual: null } });
      expect(cleared.status).toBe(200);
      expect(cleared.body.precios.mensual).toBeNull();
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
