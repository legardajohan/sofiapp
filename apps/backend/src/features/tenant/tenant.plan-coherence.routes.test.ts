import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import app from '../../app.js';
import { Tenant } from './tenant.model.js';
import { Subscription } from '../billing/subscription.model.js';
import { Payment } from '../billing/payment.model.js';
import { createPayablePlan, createTenantWithPrincipal } from '../billing/billing.test-helpers.js';

// HU-SAAS-05: create = activate, «Cambiar plan» and the superadmin subscription read.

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

const base = (slug: string): Record<string, unknown> => ({
  nombre: 'Empresa HU05',
  slug,
  contacto: { email: `${slug}@empresa.com`, telefono: '3001234567' },
});

describe('POST /api/admin/tenants — create = activate (HU-SAAS-05)', () => {
  it('plan without period, bad period, plan without planId, root planId or extra key -> 400, nothing created', async () => {
    const planId = await createPayablePlan();
    const bodies: Record<string, unknown>[] = [
      { ...base('h5-a'), plan: { planId } },
      { ...base('h5-b'), plan: { planId, period: 'bienal' } },
      { ...base('h5-c'), plan: { period: 'mensual' } },
      { ...base('h5-d'), planId },
      { ...base('h5-e'), extra: 1 },
    ];
    for (const body of bodies) {
      expect((await send('post', '/api/admin/tenants', body)).status).toBe(400);
    }
    expect(await Tenant.countDocuments({ slug: /^h5-/ })).toBe(0);
    expect(await Subscription.countDocuments({})).toBe(0);
  });

  it('with plan + period -> 201, active subscription, tenant activo with the plan', async () => {
    const planId = await createPayablePlan();
    const res = await send('post', '/api/admin/tenants', {
      ...base('h5-plan'),
      plan: { planId, period: 'trimestral' },
    });
    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('activo');
    expect(res.body.planId).toBe(planId);
    expect(res.body.subscription).toMatchObject({
      estado: 'activa',
      planId,
      periodo: 'trimestral',
      origen: 'manual',
      activatedBy: SUPER_ID,
    });
    const from = new Date(res.body.subscription.vigenciaDesde as string);
    const until = new Date(res.body.subscription.vigenciaHasta as string);
    const months =
      (until.getUTCFullYear() - from.getUTCFullYear()) * 12 +
      until.getUTCMonth() -
      from.getUTCMonth();
    expect(months).toBe(3);
  });

  it('without plan -> 201, subscription null, tenant prueba and no subscription document', async () => {
    const res = await send('post', '/api/admin/tenants', base('h5-sin'));
    expect(res.status).toBe(201);
    expect(res.body.subscription).toBeNull();
    expect(res.body.estado).toBe('prueba');
    expect(res.body.planId).toBeUndefined();
    expect(await Subscription.countDocuments({})).toBe(0);
  });

  it('unknown plan -> 409 and nothing is created; no token 401; admin role 403', async () => {
    const res = await send('post', '/api/admin/tenants', {
      ...base('h5-409'),
      plan: { planId: new Types.ObjectId().toHexString(), period: 'mensual' },
    });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Plan no disponible.');
    expect(await Tenant.countDocuments({ slug: 'h5-409' })).toBe(0);
    expect((await send('post', '/api/admin/tenants', base('h5-401'), null)).status).toBe(401);
    const { token } = await createTenantWithPrincipal('activo');
    expect((await send('post', '/api/admin/tenants', base('h5-403'), token)).status).toBe(403);
    expect(await Tenant.countDocuments({ slug: { $in: ['h5-401', 'h5-403'] } })).toBe(0);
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
