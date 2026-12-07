import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import app from '../../app.js';
import { Tenant } from './tenant.model.js';
import { Subscription } from '../billing/subscription.model.js';
import { Payment } from '../billing/payment.model.js';
import { UserModel } from '../users/user.model.js';
import { findScoped } from '../../repositories/base.repository.js';
import { createPayablePlan, createTenantWithPrincipal } from '../billing/billing.test-helpers.js';

// HU-SAAS-06 (signup without plan, replaces HU-SAAS-05 create = activate), «Cambiar plan» and the superadmin subscription read.

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CSRF = 'test-csrf-token';
const SUPER_ID = '507f1f77bcf86cd799439011';

const superToken = (): string =>
  jwt.sign(
    {
      sub: SUPER_ID,
      tenantId: null,
      email: 'super@sofiapp.com',
      nombre: 'Super Admin',
      rol: 'superadmin',
      activo: true,
    },
    SECRET,
    { expiresIn: '1h' },
  );

const send = (
  method: 'post' | 'patch',
  path: string,
  body: Record<string, unknown>,
  token: string | null = superToken(),
): request.Test => {
  const cookies = token ? [`token=${token}`, `csrfToken=${CSRF}`] : [`csrfToken=${CSRF}`];
  return request(app)[method](path).set('Cookie', cookies).set('X-CSRF-Token', CSRF).send(body);
};

const get = (path: string, token: string | null = superToken()): request.Test =>
  request(app).get(path).set('Cookie', token ? `token=${token}` : '');

/** Fixtures insert raw documents (no timestamps); the response mapper needs them. */
async function withTimestamps(tenantId: string): Promise<void> {
  await Tenant.collection.updateOne(
    { _id: new Types.ObjectId(tenantId) },
    { $set: { createdAt: new Date(), updatedAt: new Date() } },
  );
}

const principal = (slug: string): Record<string, unknown> => ({
  nombre: 'Principal',
  email: `principal@${slug}.test`,
  password: 'password123',
});

const base = (slug: string): Record<string, unknown> => ({
  nombre: 'Empresa HU06',
  slug,
  contacto: { email: `${slug}@empresa.com`, telefono: '3001234567' },
  adminUser: principal(slug),
});

describe('POST /api/admin/tenants — signup without plan (HU-SAAS-06)', () => {
  it('CA 1: no adminUser, incomplete adminUser, plan, loose planId or extra key -> 400, nothing created', async () => {
    const planId = await createPayablePlan();
    const { adminUser: _omit, ...noAdmin } = base('h6-a');
    const bodies: Record<string, unknown>[] = [
      noAdmin,
      { ...base('h6-b'), adminUser: { nombre: 'P', email: 'x@y.test', password: 'password123' } },
      { ...base('h6-c'), adminUser: { nombre: 'Principal', email: 'bad', password: 'password123' } },
      { ...base('h6-d'), adminUser: { nombre: 'Principal', email: 'x@y.test', password: 'short' } },
      { ...base('h6-e'), adminUser: { nombre: 'Principal', email: 'x@y.test' } },
      { ...base('h6-f'), plan: { planId, period: 'mensual' } },
      { ...base('h6-g'), plan: null },
      { ...base('h6-h'), planId },
      { ...base('h6-i'), extra: 1 },
    ];
    for (const body of bodies) {
      expect((await send('post', '/api/admin/tenants', body)).status).toBe(400);
    }
    expect(await Tenant.countDocuments({ slug: /^h6-/ })).toBe(0);
    expect(await UserModel.countDocuments({})).toBe(0);
    expect(await Subscription.countDocuments({})).toBe(0);
  });

  it('CA 2 and 3: 201 without subscription, tenant prueba, one principal who can be read', async () => {
    const res = await send('post', '/api/admin/tenants', base('h6-ok'));
    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('prueba');
    expect(res.body.planId).toBeUndefined();
    expect(res.body).not.toHaveProperty('subscription');
    expect(await Subscription.countDocuments({})).toBe(0);

    const sub = await get(`/api/admin/tenants/${res.body._id}/subscription`);
    expect(sub.body.estado).toBe('sin_plan');

    const users = await UserModel.find({ tenantId: res.body._id }).lean();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ esPrincipal: true, rol: 'admin', rolEmpresa: 'administrador' });
    const read = await get(`/api/admin/tenants/${res.body._id}/principal`);
    expect(read.status).toBe(200);
    expect(read.body.email).toBe('principal@h6-ok.test');
  });

  it('CA 4: duplicated slug -> 409 and a user email used by another tenant -> 409 without leftovers', async () => {
    expect((await send('post', '/api/admin/tenants', base('h6-dup'))).status).toBe(201);
    expect((await send('post', '/api/admin/tenants', base('h6-dup'))).status).toBe(409);
    const clash = { ...base('h6-mail'), adminUser: principal('h6-dup') };
    const res = await send('post', '/api/admin/tenants', clash);
    expect(res.status).toBe(409);
    expect(await Tenant.countDocuments({ slug: 'h6-mail' })).toBe(0);
    expect(await UserModel.countDocuments({})).toBe(1);
  });

  it('CA 5: a company created without a plan is activated by hand -> activa / activo', async () => {
    const created = await send('post', '/api/admin/tenants', base('h6-act'));
    const planId = await createPayablePlan();
    const res = await send('patch', `/api/admin/tenants/${created.body._id}/plan`, {
      planId,
      period: 'mensual',
    });
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('activo');
    expect(res.body.subscription.estado).toBe('activa');
  });

  it('CA 13: each principal lives only in its own tenant and creating B leaves A untouched', async () => {
    const a = await send('post', '/api/admin/tenants', base('h6-iso-a'));
    const usersOfA = await findScoped(UserModel, a.body._id).lean();
    const b = await send('post', '/api/admin/tenants', base('h6-iso-b'));
    expect(await findScoped(UserModel, a.body._id).lean()).toEqual(usersOfA);
    const usersOfB = await findScoped(UserModel, b.body._id).lean();
    expect(usersOfA.map((u) => u.email)).toEqual(['principal@h6-iso-a.test']);
    expect(usersOfB.map((u) => u.email)).toEqual(['principal@h6-iso-b.test']);
    expect(await Subscription.countDocuments({})).toBe(0);
  });

  it('401 without token and 403 for an admin of a company', async () => {
    expect((await send('post', '/api/admin/tenants', base('h6-401'), null)).status).toBe(401);
    const { token } = await createTenantWithPrincipal('activo');
    expect((await send('post', '/api/admin/tenants', base('h6-403'), token)).status).toBe(403);
    expect(await Tenant.countDocuments({ slug: { $in: ['h6-401', 'h6-403'] } })).toBe(0);
  });
});

describe('PATCH /:id/plan/change and GET /:id/subscription (HU-SAAS-05)', () => {
  it('changes the plan keeping the validity -> 200; no payment is created', async () => {
    const { tenantId } = await createTenantWithPrincipal('prueba');
    await withTimestamps(tenantId);
    const planA = await createPayablePlan('A');
    const planB = await createPayablePlan('B');
    const activated = await send('patch', `/api/admin/tenants/${tenantId}/plan`, {
      planId: planA,
      period: 'anual',
    });
    const res = await send('patch', `/api/admin/tenants/${tenantId}/plan/change`, { planId: planB });
    expect(res.status).toBe(200);
    expect(res.body.planId).toBe(planB);
    expect(res.body.estado).toBe('activo');
    expect(res.body.subscription).toMatchObject({
      planId: planB,
      planChangedBy: SUPER_ID,
      periodo: 'anual',
      vigenciaDesde: activated.body.subscription.vigenciaDesde,
      vigenciaHasta: activated.body.subscription.vigenciaHasta,
    });
    expect(await Payment.countDocuments({})).toBe(0);

    const read = await get(`/api/admin/tenants/${tenantId}/subscription`);
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ planId: planB, planChangedBy: SUPER_ID });
  });

  it('rejections: no subscription 409, same plan 409, extra keys / bad id 400, unknown tenant 404', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planA = await createPayablePlan('A');
    const url = `/api/admin/tenants/${tenantId}/plan/change`;
    expect((await send('patch', url, { planId: planA })).status).toBe(409);
    await send('patch', `/api/admin/tenants/${tenantId}/plan`, { planId: planA, period: 'mensual' });
    expect((await send('patch', url, { planId: planA })).body.message).toBe(
      'La empresa ya tiene ese plan.',
    );
    expect((await send('patch', url, { planId: planA, period: 'anual' })).status).toBe(400);
    expect((await send('patch', url, { planId: 'nope' })).status).toBe(400);
    expect((await send('patch', url, {})).status).toBe(400);
    const missing = `/api/admin/tenants/${new Types.ObjectId().toHexString()}/plan/change`;
    expect((await send('patch', missing, { planId: planA })).status).toBe(404);
  });

  it('GET without subscription -> sin_plan and nothing written; 404, 401 and 403', async () => {
    const { tenantId, token } = await createTenantWithPrincipal('activo');
    const res = await get(`/api/admin/tenants/${tenantId}/subscription`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ estado: 'sin_plan', planChangedBy: null, activatedBy: null });
    expect(await Subscription.countDocuments({})).toBe(0);
    const unknown = new Types.ObjectId().toHexString();
    expect((await get(`/api/admin/tenants/${unknown}/subscription`)).status).toBe(404);
    expect((await get(`/api/admin/tenants/${tenantId}/subscription`, null)).status).toBe(401);
    expect((await get(`/api/admin/tenants/${tenantId}/subscription`, token)).status).toBe(403);
    const planA = await createPayablePlan('A');
    const change = `/api/admin/tenants/${tenantId}/plan/change`;
    expect((await send('patch', change, { planId: planA }, token)).status).toBe(403);
    expect((await send('patch', change, { planId: planA }, null)).status).toBe(401);
  });
});
