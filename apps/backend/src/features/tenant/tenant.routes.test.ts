import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { Types } from 'mongoose';
import { Tenant } from './tenant.model.js';
import { createPayablePlan, createTenantWithPrincipal } from '../billing/billing.test-helpers.js';

// SECRET debe coincidir con la variable JWT_SECRET configurada en vitest.config.ts
const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const makeSuperadminToken = () =>
  jwt.sign(
    {
      sub: '507f1f77bcf86cd799439011',
      tenantId: null,
      email: 'super@sofiapp.com',
      nombre: 'Super Admin',
      rol: 'superadmin',
      activo: true,
    },
    SECRET,
    { expiresIn: '1h' }
  );

const makeAdminToken = (tenantId: string) =>
  jwt.sign(
    {
      sub: '507f1f77bcf86cd799439012',
      tenantId,
      email: 'admin@empresa.com',
      nombre: 'Admin',
      rol: 'admin',
      activo: true,
    },
    SECRET,
    { expiresIn: '1h' }
  );

describe('GET /api/admin/tenants — aislamiento (HU-SAAS-01)', () => {
  it('sin JWT → 401', async () => {
    const res = await request(app).get('/api/admin/tenants');
    expect(res.status).toBe(401);
  });

  it('con JWT de rol admin (no superadmin) → 403', async () => {
    const tenantId = '507f1f77bcf86cd799439013';
    const token = makeAdminToken(tenantId);
    const res = await request(app)
      .get('/api/admin/tenants')
      .set('Cookie', `token=${token}`);
    expect(res.status).toBe(403);
  });

  it('con JWT de superadmin → 200', async () => {
    const token = makeSuperadminToken();
    const res = await request(app)
      .get('/api/admin/tenants')
      .set('Cookie', `token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('total');
  });
});

describe('POST /api/admin/tenants (HU-SAAS-01)', () => {
  const CSRF = 'test-csrf-token';

  it('crea empresa con datos válidos y JWT superadmin → 201', async () => {
    const token = makeSuperadminToken();
    const res = await request(app)
      .post('/api/admin/tenants')
      .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send({
        nombre: 'Nueva Empresa',
        slug: 'nueva-empresa',
        contacto: { email: 'nueva@empresa.com', telefono: '3001234567' },
        adminUser: { nombre: 'Principal', email: 'principal@nueva.test', password: 'password123' },
      });

    expect(res.status).toBe(201);
    expect(res.body._id).toBeDefined();
    expect(res.body.nombre).toBe('Nueva Empresa');
    expect(res.body.estado).toBe('prueba');

    const db = await Tenant.findById(res.body._id).lean();
    expect(db).not.toBeNull();
  });

  it('slug duplicado → 409', async () => {
    const token = makeSuperadminToken();
    const payload = {
      nombre: 'Dup Empresa',
      slug: 'dup-empresa',
      contacto: { email: 'dup@empresa.com', telefono: '3001234568' },
      adminUser: { nombre: 'Principal', email: 'principal@dup.test', password: 'password123' },
    };

    await request(app)
      .post('/api/admin/tenants')
      .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send(payload);

    const res = await request(app)
      .post('/api/admin/tenants')
      .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send(payload);

    expect(res.status).toBe(409);
  });
});

/** Fixtures insert raw documents (no timestamps); the response mapper needs them. */
async function withTimestamps(tenantId: string): Promise<void> {
  await Tenant.collection.updateOne(
    { _id: new Types.ObjectId(tenantId) },
    { $set: { createdAt: new Date(), updatedAt: new Date() } },
  );
}

describe('PATCH /api/admin/tenants/:id/plan — manual activation (HU-BILL-03)', () => {
  const CSRF = 'test-csrf-token';
  const patch = (path: string, body: Record<string, unknown>, token = makeSuperadminToken()) =>
    request(app)
      .patch(path)
      .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send(body);

  it('without period, with an invalid period or with extra keys -> 400', async () => {
    const { tenantId } = await createTenantWithPrincipal('prueba');
    const planId = await createPayablePlan();
    const url = `/api/admin/tenants/${tenantId}/plan`;
    expect((await patch(url, { planId })).status).toBe(400);
    expect((await patch(url, { planId, period: 'bienal' })).status).toBe(400);
    expect((await patch(url, { planId, period: 'anual', extra: 1 })).status).toBe(400);
  });

  it('no token -> 401; admin role -> 403; unknown company -> 404', async () => {
    const { tenantId, token } = await createTenantWithPrincipal('prueba');
    const planId = await createPayablePlan();
    const url = `/api/admin/tenants/${tenantId}/plan`;
    const noToken = await request(app)
      .patch(url)
      .set('Cookie', `csrfToken=${CSRF}`)
      .set('X-CSRF-Token', CSRF)
      .send({ planId, period: 'anual' });
    expect(noToken.status).toBe(401);
    expect((await patch(url, { planId, period: 'anual' }, token)).status).toBe(403);
    const missing = await patch(`/api/admin/tenants/${new Types.ObjectId().toHexString()}/plan`, {
      planId,
      period: 'anual',
    });
    expect(missing.status).toBe(404);
  });

  it('a period without price -> 200 with the subscription, audit and trial promoted to activo', async () => {
    const { tenantId } = await createTenantWithPrincipal('prueba');
    await withTimestamps(tenantId);
    const planId = await createPayablePlan('Solo mensual', { mensual: '119000' });
    const res = await patch(`/api/admin/tenants/${tenantId}/plan`, { planId, period: 'anual' });
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('activo');
    expect(res.body.planId).toBe(planId);
    expect(res.body.subscription).toMatchObject({
      estado: 'activa',
      origen: 'manual',
      periodo: 'anual',
      activatedBy: '507f1f77bcf86cd799439011',
      planId,
    });
    expect(res.body.subscription.activatedAt).toEqual(expect.any(String));
    expect(res.body.subscription.vigenciaHasta).toEqual(expect.any(String));
  });
});

describe('PATCH /api/admin/tenants/:id — one way to change the plan (HU-BILL-03)', () => {
  const CSRF = 'test-csrf-token';
  const patch = (id: string, body: Record<string, unknown>) =>
    request(app)
      .patch(`/api/admin/tenants/${id}`)
      .set('Cookie', [`token=${makeSuperadminToken()}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send(body);

  it('planId or an unknown key -> 400 and nothing is written', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planId = await createPayablePlan();
    const withPlan = await patch(tenantId, { nombre: 'Nuevo nombre', planId });
    expect(withPlan.status).toBe(400);
    expect((await patch(tenantId, { foo: 'bar' })).status).toBe(400);
    const db = await Tenant.findById(tenantId).lean();
    expect(db?.planId).toBeUndefined();
    expect(db?.nombre).not.toBe('Nuevo nombre');
  });

  it('without planId it still updates name and contact', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await withTimestamps(tenantId);
    const res = await patch(tenantId, {
      nombre: 'Renombrada',
      contacto: { email: 'c@c.com', telefono: '3009998888' },
    });
    expect(res.status).toBe(200);
    expect(res.body.nombre).toBe('Renombrada');
  });

  it('POST with a root planId answers 400 (HU-SAAS-05: the plan travels as { plan: { planId, period } })', async () => {
    const planId = await createPayablePlan();
    const res = await request(app)
      .post('/api/admin/tenants')
      .set('Cookie', [`token=${makeSuperadminToken()}`, `csrfToken=${CSRF}`])
      .set('X-CSRF-Token', CSRF)
      .send({
        nombre: 'Con plan',
        slug: 'con-plan-bill03',
        contacto: { email: 'cp@empresa.com', telefono: '3001234569' },
        planId,
      });
    expect(res.status).toBe(400);
  });
});
