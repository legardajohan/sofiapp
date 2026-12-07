import { describe, it, expect, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import app from '../../app.js';
import { Tenant } from '../tenant/tenant.model.js';
import { createScoped } from '../../repositories/base.repository.js';
import { crearTenant } from '../pendiente/pendiente.fixtures.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { Payment } from './payment.model.js';
import {
  crearPagoPendiente,
  obtenerPago,
  obtenerPagoPorReferencia,
  transicionarPago,
} from './payment.service.js';
import { resolverTenantPorReferencia } from './payment.resolver.js';
import { Subscription } from './subscription.model.js';
import { createAttempt } from './billing-attempt.service.js';
import { saveFiscalProfile } from './billing-fiscal-profile.service.js';
import {
  activateSubscriptionManually,
  changeSubscriptionPlan,
  getAdminSubscription,
  obtenerSuscripcion,
} from './subscription.service.js';
import { createTenant } from '../tenant/tenant-create.service.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import {
  cookie,
  createPayablePlan,
  createTenantWithPrincipal,
  currentAcceptances,
  validProfile,
} from './billing.test-helpers.js';

/** CA-15 — aislamiento multi-tenant de la pasarela (HT-PAY-04). */
describe('HT-PAY-04 — aislamiento de billing', () => {
  let tenantA: Types.ObjectId;
  let tenantB: Types.ObjectId;
  let a: string;
  let b: string;

  beforeEach(async () => {
    await asegurarIndicesBilling();
    tenantA = await crearTenant('EmpresaA');
    tenantB = await crearTenant('EmpresaB');
    a = tenantA.toHexString();
    b = tenantB.toHexString();
  });

  it('el pago de A no se lee desde B (por id ni por referencia)', async () => {
    const pago = await crearPagoPendiente(a, dtoPago());
    await expect(obtenerPago(b, pago._id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(obtenerPagoPorReferencia(b, pago.reference)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('transicionar el pago de A con el tenant B → 404 y A sigue PENDIENTE', async () => {
    const pago = await crearPagoPendiente(a, dtoPago());
    await expect(
      transicionarPago(b, pago._id, 'APROBADO', { origen: 'webhook' }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect((await obtenerPago(a, pago._id)).estado).toBe('PENDIENTE');
  });

  it('un tenantId inyectado en los datos lo sobrescribe el del argumento', async () => {
    const dto = { ...dtoPago(), tenantId: b } as ReturnType<typeof dtoPago>;
    const pago = await crearPagoPendiente(a, dto);
    const doc = await Payment.collection.findOne({ reference: pago.reference });
    expect(String(doc?.tenantId)).toBe(a);
  });

  it('A y B tienen cada uno su PENDIENTE a la vez', async () => {
    await expect(crearPagoPendiente(a, dtoPago())).resolves.toMatchObject({ estado: 'PENDIENTE' });
    await expect(crearPagoPendiente(b, dtoPago())).resolves.toMatchObject({ estado: 'PENDIENTE' });
    expect(await Payment.countDocuments({})).toBe(2);
  });

  it('la suscripción de A no la ve B', async () => {
    await createScoped(Subscription, tenantA, { estado: 'activa', periodo: 'anual' });
    expect((await obtenerSuscripcion(a)).estado).toBe('activa');
    expect((await obtenerSuscripcion(b)).estado).toBe('sin_plan');
  });

  it('resolverTenantPorReferencia devuelve el tenant dueño, nunca el otro', async () => {
    const pagoA = await crearPagoPendiente(a, dtoPago());
    const pagoB = await crearPagoPendiente(b, dtoPago());
    expect((await resolverTenantPorReferencia(pagoA.reference))?.tenantId).toBe(a);
    expect((await resolverTenantPorReferencia(pagoB.reference))?.tenantId).toBe(b);
  });

  it('transicionar B no toca a A', async () => {
    const pagoA = await crearPagoPendiente(a, dtoPago());
    const pagoB = await crearPagoPendiente(b, dtoPago());
    await transicionarPago(b, pagoB._id, 'APROBADO', { origen: 'webhook' });
    expect((await obtenerPago(a, pagoA._id)).estado).toBe('PENDIENTE');
  });
});

/** HU-BILL-02 — multi-tenant isolation of the tenant HTTP endpoints. */
describe('HU-BILL-02 — HTTP isolation of /api/billing', () => {
  async function createAttemptOverHttp(token: string, planId: string): Promise<string> {
    const res = await request(app)
      .post('/api/billing/attempts')
      .set(cookie(token))
      .send({ planId, period: 'mensual', acceptances: await currentAcceptances() });
    expect(res.status).toBe(201);
    return res.body.reference as string;
  }

  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  it('GET /attempts/<ref of B> with A token → 404; with B token → 200', async () => {
    const A = await createTenantWithPrincipal();
    const B = await createTenantWithPrincipal();
    const planId = await createPayablePlan('Iso1');
    for (const t of [A, B]) {
      await request(app).put('/api/billing/fiscal-profile').set(cookie(t.token)).send(validProfile());
    }
    const refB = await createAttemptOverHttp(B.token, planId);
    const fromA = await request(app).get(`/api/billing/attempts/${refB}`).set('Cookie', `token=${A.token}`);
    expect(fromA.status).toBe(404);
    const fromB = await request(app).get(`/api/billing/attempts/${refB}`).set('Cookie', `token=${B.token}`);
    expect(fromB.status).toBe(200);
  });

  it('GET /payments only lists the payments of the token tenant', async () => {
    const A = await createTenantWithPrincipal();
    const B = await createTenantWithPrincipal();
    const planId = await createPayablePlan('Iso2');
    for (const t of [A, B]) {
      await request(app).put('/api/billing/fiscal-profile').set(cookie(t.token)).send(validProfile());
    }
    const refA = await createAttemptOverHttp(A.token, planId);
    await createAttemptOverHttp(B.token, planId);
    const res = await request(app).get('/api/billing/payments').set('Cookie', `token=${A.token}`);
    expect(res.body.total).toBe(1);
    expect(res.body.data.map((p: { reference: string }) => p.reference)).toEqual([refA]);
  });

  it('PUT /fiscal-profile only modifies the token tenant', async () => {
    const A = await createTenantWithPrincipal('activo', '111');
    const B = await createTenantWithPrincipal('activo', '222');
    const res = await request(app)
      .put('/api/billing/fiscal-profile')
      .set(cookie(A.token))
      .send(validProfile());
    expect(res.status).toBe(200);
    expect((await Tenant.findById(A.tenantId).lean())?.fiscalProfile?.legalName).toBe(
      'Empresa de Prueba SAS',
    );
    const b = await Tenant.findById(B.tenantId).lean();
    expect(b?.fiscalProfile).toBeUndefined();
    expect(b?.nit).toBe('222');
  });

  it('a tenantId in body, query or params does not change who is affected', async () => {
    const A = await createTenantWithPrincipal();
    const B = await createTenantWithPrincipal();
    // body: the strict schema rejects it and B receives nothing.
    const withBody = await request(app)
      .put('/api/billing/fiscal-profile')
      .set(cookie(A.token))
      .send({ ...validProfile(), tenantId: B.tenantId });
    expect(withBody.status).toBe(400);
    expect((await Tenant.findById(B.tenantId).lean())?.fiscalProfile).toBeUndefined();
    // query: ignored; the list is still the token tenant's.
    const planId = await createPayablePlan('Iso3');
    await request(app).put('/api/billing/fiscal-profile').set(cookie(B.token)).send(validProfile());
    await createAttemptOverHttp(B.token, planId);
    const withQuery = await request(app)
      .get(`/api/billing/payments?tenantId=${B.tenantId}`)
      .set('Cookie', `token=${A.token}`);
    expect(withQuery.status).toBe(200);
    expect(withQuery.body.total).toBe(0);
  });
});

describe('HU-BILL-03 — activation isolation', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  it('approving the payment of A does not create or touch the subscription or the tenant of B', async () => {
    const A = await createTenantWithPrincipal('prueba');
    const B = await createTenantWithPrincipal('prueba');
    const payment = await crearPagoPendiente(A.tenantId, dtoPago());
    await aplicarTransaccionProveedor(
      A.tenantId,
      payment._id,
      {
        id: 'tx-iso',
        reference: payment.reference,
        estado: 'APROBADO',
        estadoProveedor: 'APPROVED',
        amountInCents: payment.amountInCents,
        currency: 'COP',
        metodo: 'CARD',
        detalle: null,
      },
      'webhook',
    );
    expect(await Subscription.countDocuments({ tenantId: A.tenantId })).toBe(1);
    expect(await Subscription.countDocuments({ tenantId: B.tenantId })).toBe(0);
    expect((await Tenant.findById(B.tenantId).lean())?.estado).toBe('prueba');
    expect((await Tenant.findById(B.tenantId).lean())?.planId).toBeUndefined();
    expect((await get('/api/billing/subscription', B.token)).body.pendingReactivation).toBe(false);
  });

  it('manual activation of A does not touch B', async () => {
    const A = await createTenantWithPrincipal('prueba');
    const B = await createTenantWithPrincipal('prueba');
    const planId = await createPayablePlan();
    await activateSubscriptionManually(A.tenantId, planId, 'mensual', new Types.ObjectId().toHexString());
    expect(await Subscription.countDocuments({ tenantId: B.tenantId })).toBe(0);
    expect((await Tenant.findById(B.tenantId).lean())?.estado).toBe('prueba');
  });
});

describe('HU-SAAS-05 — plan change and create-with-plan isolation', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  it('changing the plan of A leaves the subscription and the tenant of B untouched', async () => {
    const A = await createTenantWithPrincipal('prueba');
    const B = await createTenantWithPrincipal('prueba');
    const planA = await createPayablePlan('A');
    const planB = await createPayablePlan('B');
    const actor = new Types.ObjectId().toHexString();
    await activateSubscriptionManually(A.tenantId, planA, 'mensual', actor);
    await activateSubscriptionManually(B.tenantId, planA, 'anual', actor);
    const subBefore = await Subscription.findOne({ tenantId: B.tenantId }).lean();
    const tenantBefore = await Tenant.findById(B.tenantId).lean();

    await changeSubscriptionPlan(A.tenantId, planB, actor);

    expect(await Subscription.findOne({ tenantId: B.tenantId }).lean()).toEqual(subBefore);
    expect(await Tenant.findById(B.tenantId).lean()).toEqual(tenantBefore);
    expect((await getAdminSubscription(A.tenantId)).planId).toBe(planB);
    expect((await getAdminSubscription(B.tenantId)).planId).toBe(planA);
  });

  it('creating a tenant creates no subscription and does not touch the one of another', async () => {
    const A = await createTenantWithPrincipal('prueba');
    const before = await Subscription.countDocuments({});
    const actor = new Types.ObjectId().toHexString();
    const created = await createTenant(
      {
        nombre: 'Nueva',
        slug: 'nueva-iso',
        contacto: { email: 'n@t.com', telefono: '3000000009' },
        adminUser: { nombre: 'Principal', email: 'principal-nueva@t.com', password: 'password123' },
      },
      actor,
    );
    expect(await Subscription.countDocuments({})).toBe(before);
    expect(await Subscription.countDocuments({ tenantId: created._id })).toBe(0);
    expect(await Subscription.countDocuments({ tenantId: A.tenantId })).toBe(0);
    expect((await getAdminSubscription(A.tenantId)).estado).toBe('sin_plan');
  });
});

function get(url: string, token: string): request.Test {
  return request(app).get(url).set('Cookie', `token=${token}`);
}

describe('HU-BILL-08 — subscription and upgrade rule isolation', () => {
  const DAY = 86_400_000;
  const ACTOR = { userId: '507f1f77bcf86cd799439012', ip: '203.0.113.9' };

  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  async function activeIn(tenantId: string, tier: number): Promise<string> {
    const planId = await createPayablePlan(`Iso-${new Types.ObjectId().toHexString()}`, { mensual: '119000' }, { tier });
    await Subscription.create({
      tenantId,
      estado: 'activa',
      planId,
      planVersion: 1,
      periodo: 'mensual',
      origen: 'pago',
      vigenciaDesde: new Date(),
      vigenciaHasta: new Date(Date.now() + 10 * DAY),
    });
    return planId;
  }

  it('A does not see the subscription plan or payments of B', async () => {
    const A = await createTenantWithPrincipal();
    const B = await createTenantWithPrincipal();
    const planB = await activeIn(B.tenantId, 3);
    const res = await get('/api/billing/subscription', A.token);
    expect(res.body).toMatchObject({ estado: 'sin_plan', plan: null, daysRemaining: null });
    expect(JSON.stringify(res.body)).not.toContain(planB);
    // tenantId in the query changes nothing
    const spoof = await get(`/api/billing/subscription?tenantId=${B.tenantId}`, A.token);
    expect(spoof.body.plan).toBeNull();
  });

  it('the upgrade rule of A only uses the subscription of A', async () => {
    const A = await createTenantWithPrincipal();
    const B = await createTenantWithPrincipal();
    await saveFiscalProfile(A.tenantId, validProfile());
    await saveFiscalProfile(B.tenantId, validProfile());
    const tier1 = await createPayablePlan('Iso-T1', { mensual: '119000' }, { tier: 1 });
    const accept = currentAcceptances();

    // B on tier 3 does not block A (no plan) from paying tier 1.
    await activeIn(B.tenantId, 3);
    await expect(
      createAttempt(A.tenantId, ACTOR, { planId: tier1, period: 'mensual', acceptances: accept }),
    ).resolves.toBeDefined();

    // A on tier 2 is blocked from tier 1 while a tenant without plan is not.
    const C = await createTenantWithPrincipal();
    await saveFiscalProfile(C.tenantId, validProfile());
    await Subscription.deleteMany({ tenantId: A.tenantId });
    await activeIn(A.tenantId, 2);
    await expect(
      createAttempt(A.tenantId, ACTOR, { planId: tier1, period: 'mensual', acceptances: accept }),
    ).rejects.toMatchObject({ statusCode: 409, message: 'Para bajar de plan, contáctanos' });
    await expect(
      createAttempt(C.tenantId, ACTOR, { planId: tier1, period: 'mensual', acceptances: accept }),
    ).resolves.toBeDefined();
  });
});
