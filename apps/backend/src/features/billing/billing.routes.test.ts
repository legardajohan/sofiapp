import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { Types } from 'mongoose';
import { crearUsuario } from '../users/user.test-helpers.js';
import { Subscription } from './subscription.model.js';
import { crearPagoPendiente, transicionarPago } from './payment.service.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import {
  SECRET,
  cookie,
  createPayablePlan,
  createTenantWithPrincipal,
  currentAcceptances,
  stub,
  setSubscriptionState,
  tokenFor,
  validProfile,
} from './billing.test-helpers.js';
import { resetThrottleForTests } from './billing-status-poll.throttle.js';

const get = (url: string, token: string) => request(app).get(url).set('Cookie', `token=${token}`);

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetThrottleForTests();
});

const GET_ROUTES = [
  '/api/billing/plans',
  '/api/billing/subscription',
  '/api/billing/fiscal-profile',
  '/api/billing/terms',
  '/api/billing/payments',
  '/api/billing/attempts/SOFI-AAAAAAAAAAAAAAAAAAAAAAAA',
];

describe('/api/billing — access', () => {
  it('no token → 401', async () => {
    for (const url of GET_ROUTES) expect((await request(app).get(url)).status).toBe(401);
  });

  it('an admin who is not the principal user → 403 on the whole surface', async () => {
    const { tenantId } = await createTenantWithPrincipal();
    const other = await crearUsuario(tenantId, { esPrincipal: false });
    const token = tokenFor(other.id, tenantId);
    for (const url of GET_ROUTES) expect((await get(url, token)).status).toBe(403);
    expect(
      (await request(app).put('/api/billing/fiscal-profile').set(cookie(token)).send(validProfile())).status,
    ).toBe(403);
    expect((await request(app).post('/api/billing/attempts').set(cookie(token)).send({})).status).toBe(403);
  });

  it('a superadmin → 403', async () => {
    const token = jwt.sign(
      { sub: '507f1f77bcf86cd799439011', tenantId: null, email: 's@s.com', nombre: 'S', rol: 'superadmin', activo: true },
      SECRET,
      { expiresIn: '1h' },
    );
    for (const url of GET_ROUTES) expect((await get(url, token)).status).toBe(403);
  });

  it.each(['suspendido', 'prueba'] as const)(
    'the principal user of a %s tenant CAN create an attempt (exempt from requireCurrentSubscription)',
    async (status) => {
      const { token } = await createTenantWithPrincipal(status);
      await request(app).put('/api/billing/fiscal-profile').set(cookie(token)).send(validProfile());
      const planId = await createPayablePlan();
      const res = await request(app)
        .post('/api/billing/attempts')
        .set(cookie(token))
        .send({ planId, period: 'mensual', acceptances: await currentAcceptances() });
      expect(res.status).toBe(201);
    },
  );
});

describe('GET /plans — catalog without costing', () => {
  it('lists only payable plans with the breakdown as strings and no costing data', async () => {
    const { token } = await createTenantWithPrincipal();
    await createPayablePlan('Payable', { mensual: '119000', trimestral: '321300' });
    await createPayablePlan('No prices', {});
    const res = await get('/api/billing/plans', token);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    const plan = res.body[0];
    expect(plan.name).toBe('Payable');
    expect(plan.limits.admins).toEqual(expect.any(Number));
    expect(plan.profileCount).toBe(0);
    expect(Object.keys(plan.prices).sort()).toEqual(['mensual', 'trimestral']);
    expect(plan.prices.mensual).toEqual({
      totalCop: '119000.00',
      baseCop: '100000.00',
      vatCop: '19000.00',
      monthlyEquivalentCop: '119000.00',
      savingsPct: null,
    });
    expect(plan.prices.trimestral.monthlyEquivalentCop).toBe('107100.00');
    expect(plan.prices.trimestral.savingsPct).toBe(10);
    const keys = Object.keys(plan);
    for (const forbidden of ['costoEstimado', 'fotografiaFinanciera', 'precio', 'margen', 'perfilesPermitidos']) {
      expect(keys).not.toContain(forbidden);
    }
    expect(JSON.stringify(res.body)).not.toContain('costoEstimado');
    expect(JSON.stringify(res.body)).not.toContain('fotografiaFinanciera');
  });
});

describe('GET /plans — profile count', () => {
  it('exposes the number of profiles but never the list', async () => {
    const { token } = await createTenantWithPrincipal();
    await createPayablePlan('WithProfiles', { mensual: '119000' }, { perfilesPermitidos: ['vendedor', 'gerente'] });
    const res = await get('/api/billing/plans', token);
    expect(res.body[0].profileCount).toBe(2);
    expect(JSON.stringify(res.body)).not.toContain('vendedor');
  });
});

describe('GET /terms', () => {
  it('returns only the 3 SofiApp documents (no wompi key) and does not call the provider', async () => {
    const { token } = await createTenantWithPrincipal();
    const spy = vi.spyOn(stub(), 'obtenerTokensAceptacion').mockRejectedValue(new Error('Wompi down'));
    const res = await get('/api/billing/terms', token);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('wompi');
    expect(spy).not.toHaveBeenCalled();
    expect(res.body.sofiapp.map((d: { type: string }) => d.type)).toEqual(['terms', 'privacy', 'data-policy']);
    for (const d of res.body.sofiapp) {
      expect(d.url).toBe('https://landing-page-sofiapp-final.vercel.app/#terminos');
      expect(d.version).toBe('2026-11');
    }
  });
});

describe('fiscal profile over HTTP', () => {
  it('GET prefills from tenant.nit; PUT validates the check digit and saves', async () => {
    const { token } = await createTenantWithPrincipal('activo', '900123456');
    const prefilled = await get('/api/billing/fiscal-profile', token);
    expect(prefilled.status).toBe(200);
    expect(prefilled.body.complete).toBe(false);
    expect(prefilled.body.profile).toMatchObject({ documentType: 'NIT', documentNumber: '900123456' });

    const bad = await request(app)
      .put('/api/billing/fiscal-profile')
      .set(cookie(token))
      .send(validProfile({ checkDigit: '0' }));
    expect(bad.status).toBe(400);

    const ok = await request(app).put('/api/billing/fiscal-profile').set(cookie(token)).send(validProfile());
    expect(ok.status).toBe(200);
    expect(ok.body.complete).toBe(true);
  });
});

describe('POST /attempts — the amount never comes from the client', () => {
  it.each([
    ['amountInCents', 1],
    ['amount', 1],
    ['precio', 1],
    ['tenantId', '507f1f77bcf86cd799439011'],
    ['anyOtherKey', 'x'],
  ])('the extra key %s → 400', async (key, value) => {
    const { token } = await createTenantWithPrincipal();
    const planId = await createPayablePlan();
    const res = await request(app)
      .post('/api/billing/attempts')
      .set(cookie(token))
      .send({ planId, period: 'mensual', acceptances: await currentAcceptances(), [key]: value });
    expect(res.status).toBe(400);
  });

  it.each([
    ['wompiAcceptanceToken', 'tok'],
    ['wompiPersonalDataToken', 'tok'],
  ])('a Wompi token (%s) inside acceptances → 400', async (key, value) => {
    const { token } = await createTenantWithPrincipal();
    const planId = await createPayablePlan();
    const acceptances = { ...currentAcceptances(), [key]: value };
    const res = await request(app)
      .post('/api/billing/attempts')
      .set(cookie(token))
      .send({ planId, period: 'mensual', acceptances });
    expect(res.status).toBe(400);
  });

  it('a missing version inside acceptances → 400', async () => {
    const { token } = await createTenantWithPrincipal();
    const planId = await createPayablePlan();
    const { dataPolicyVersion: _omitted, ...acceptances } = currentAcceptances();
    const res = await request(app)
      .post('/api/billing/attempts')
      .set(cookie(token))
      .send({ planId, period: 'mensual', acceptances });
    expect(res.status).toBe(400);
  });

  it('an extra key inside acceptances → 400', async () => {
    const { token } = await createTenantWithPrincipal();
    const planId = await createPayablePlan();
    const acceptances = { ...(await currentAcceptances()), amountInCents: 1 };
    const res = await request(app)
      .post('/api/billing/attempts')
      .set(cookie(token))
      .send({ planId, period: 'mensual', acceptances });
    expect(res.status).toBe(400);
  });

  it('a valid attempt answers 201 with the signed widget data', async () => {
    const { token } = await createTenantWithPrincipal();
    await request(app).put('/api/billing/fiscal-profile').set(cookie(token)).send(validProfile());
    const planId = await createPayablePlan('Widget', { mensual: '119000' });
    const res = await request(app)
      .post('/api/billing/attempts')
      .set(cookie(token))
      .send({ planId, period: 'mensual', acceptances: await currentAcceptances() });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ currency: 'COP', amountInCents: 11_900_000 });
    expect(res.body.signatureIntegrity).toMatch(/^[0-9a-f]{64}$/);
    expect(new URL(res.body.redirectUrl).searchParams.get('ref')).toBe(res.body.reference);
  });

  it('exceeding the attempt limit → 429', async () => {
    const { token } = await createTenantWithPrincipal();
    let last = 0;
    for (let i = 0; i < 11; i += 1) {
      last = (await request(app).post('/api/billing/attempts').set(cookie(token)).send({})).status;
    }
    expect(last).toBe(429);
  });
});

describe('GET /payments and /subscription', () => {
  it('subscription without a document → sin_plan', async () => {
    const { token } = await createTenantWithPrincipal();
    const res = await get('/api/billing/subscription', token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ estado: 'sin_plan', planId: null, planName: null });
  });

  it('the history is paginated, sorted, and validates the limit', async () => {
    const { token } = await createTenantWithPrincipal();
    await request(app).put('/api/billing/fiscal-profile').set(cookie(token)).send(validProfile());
    const planId = await createPayablePlan('Hist');
    for (const period of ['mensual', 'trimestral']) {
      await request(app)
        .post('/api/billing/attempts')
        .set(cookie(token))
        .send({ planId, period, acceptances: await currentAcceptances() });
    }
    const res = await get('/api/billing/payments?page=1&limit=1', token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 1, total: 2 });
    expect(res.body.data[0].period).toBe('trimestral');
    expect((await get('/api/billing/payments?limit=1000', token)).status).toBe(400);
  });

  it('GET /attempts/:reference with a malformed reference → 400, unknown → 404', async () => {
    const { token } = await createTenantWithPrincipal();
    expect((await get('/api/billing/attempts/not-a-reference', token)).status).toBe(400);
    expect((await get(`/api/billing/attempts/SOFI-${'A'.repeat(24)}`, token)).status).toBe(404);
  });

  it('CSRF is still required on writes', async () => {
    const { token } = await createTenantWithPrincipal();
    const withoutCsrf = await request(app)
      .put('/api/billing/fiscal-profile')
      .set('Cookie', `token=${token}`)
      .send(validProfile());
    expect(withoutCsrf.status).toBe(403);
  });
});

describe('HU-BILL-08 — GET /subscription plan card and daysRemaining', () => {
  it('returns the card of an inactive contracted plan and the days left, without internal data', async () => {
    const { tenantId, token } = await createTenantWithPrincipal();
    const planId = await createPayablePlan(
      'Gone',
      { mensual: '119000', trimestral: '321300' },
      { tier: 2, active: false, perfilesPermitidos: ['vendedor'] },
    );
    await Subscription.create({
      tenantId,
      estado: 'activa',
      planId,
      planVersion: 1,
      periodo: 'mensual',
      origen: 'pago',
      vigenciaDesde: new Date(),
      vigenciaHasta: new Date(Date.now() + 36 * 3_600_000),
      activatedBy: new Types.ObjectId(),
      planChangedBy: new Types.ObjectId(),
    });
    const res = await get('/api/billing/subscription', token);
    expect(res.status).toBe(200);
    expect(res.body.daysRemaining).toBe(2);
    expect(res.body.plan).toMatchObject({
      id: planId,
      name: 'Gone',
      tier: 2,
      featured: false,
      profileCount: 1,
      limits: { users: 3, admins: 3, messagesPerMonth: 1000, leads: 500, campaignsPerMonth: 2 },
    });
    expect(Object.keys(res.body.plan.prices).sort()).toEqual(['mensual', 'trimestral']);
    const json = JSON.stringify(res.body);
    for (const forbidden of [
      'perfilesPermitidos',
      'costoEstimado',
      'fotografiaFinanciera',
      '"precio"',
      'activatedBy',
      'planChangedBy',
    ]) {
      expect(json).not.toContain(forbidden);
    }
  });

  it('sin_plan → plan null and daysRemaining null; vencida → daysRemaining null', async () => {
    const none = await createTenantWithPrincipal();
    const a = await get('/api/billing/subscription', none.token);
    expect(a.body).toMatchObject({ plan: null, daysRemaining: null });

    const expired = await createTenantWithPrincipal();
    const planId = await createPayablePlan('Old');
    await Subscription.create({
      tenantId: expired.tenantId,
      estado: 'vencida',
      planId,
      planVersion: 1,
      periodo: 'mensual',
      origen: 'pago',
      vigenciaHasta: new Date(Date.now() - 86_400_000),
    });
    const b = await get('/api/billing/subscription', expired.token);
    expect(b.body.daysRemaining).toBeNull();
    expect(b.body.plan.name).toBe('Old');
  });
});

describe('HU-BILL-03 — pendingReactivation and audit', () => {
  it('GET /subscription: suspended tenant with a payment-origin active subscription -> true, no activatedBy', async () => {
    const { tenantId, token } = await createTenantWithPrincipal('suspendido');
    await Subscription.create({
      tenantId,
      estado: 'activa',
      origen: 'pago',
      vigenciaDesde: new Date(),
      vigenciaHasta: new Date(Date.now() + 86_400_000),
      activatedBy: new Types.ObjectId(),
      activatedAt: new Date(),
      planChangedBy: new Types.ObjectId(),
      planChangedAt: new Date(),
    });
    const res = await get('/api/billing/subscription', token);
    expect(res.status).toBe(200);
    expect(res.body.pendingReactivation).toBe(true);
    expect(res.body).not.toHaveProperty('activatedBy');
    expect(res.body).not.toHaveProperty('planChangedBy');
    expect(res.body).not.toHaveProperty('planChangedAt');
  });

  it('GET /subscription: active tenant or sin_plan -> false', async () => {
    const active = await createTenantWithPrincipal('activo');
    await Subscription.create({ tenantId: active.tenantId, estado: 'activa', origen: 'pago' });
    expect((await get('/api/billing/subscription', active.token)).body.pendingReactivation).toBe(false);

    const suspendedNoPlan = await createTenantWithPrincipal('suspendido');
    expect((await get('/api/billing/subscription', suspendedNoPlan.token)).body.pendingReactivation).toBe(false);
  });

  it.each([
    ['suspendido', true],
    ['activo', false],
  ] as const)('GET /attempts/:reference of an APROBADO payment on a %s tenant -> %s', async (status, expected) => {
    const { tenantId, token } = await createTenantWithPrincipal(status);
    const payment = await crearPagoPendiente(tenantId, dtoPago());
    await transicionarPago(tenantId, payment._id, 'APROBADO', { origen: 'webhook' });
    const res = await get(`/api/billing/attempts/${payment.reference}`, token);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APROBADO');
    expect(res.body.pendingReactivation).toBe(expected);
  });
});

describe('/api/billing — exempt from requireCurrentSubscription (ADR 0025 §3)', () => {
  it.each(['vencida', 'sin_plan'] as const)('with a %s plan the principal never gets 402', async (estado) => {
    const { tenantId, token } = await createTenantWithPrincipal('activo');
    if (estado === 'vencida') {
      await setSubscriptionState(tenantId, { estado: 'vencida', vigenciaHasta: new Date(Date.now() - 86_400_000) });
    }
    const planId = await createPayablePlan();
    const urls = [
      ...GET_ROUTES,
      `/api/billing/invoices/${new Types.ObjectId().toHexString()}/files/pdf`,
    ];
    for (const url of urls) expect((await get(url, token)).status, url).not.toBe(402);
    const put = await request(app).put('/api/billing/fiscal-profile').set(cookie(token)).send(validProfile());
    expect(put.status).toBe(200);
    const attempt = await request(app)
      .post('/api/billing/attempts')
      .set(cookie(token))
      .send({ planId, period: 'mensual', acceptances: currentAcceptances() });
    expect(attempt.status).not.toBe(402);
  });
});
