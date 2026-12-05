import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { env } from '../../config/env.js';
import { crearUsuario } from '../users/user.test-helpers.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import { SECRET, cookie, createTenantWithPrincipal, setSubscriptionState, tokenFor } from './billing.test-helpers.js';
import { PaymentMethod } from './payment-method.model.js';
import { DAY_MS, renewalReadyTenant, resetStub } from './renewal.test-helpers.js';

// HU-BILL-04 — HTTP surface of the saved card and the switch.

type Method = 'get' | 'post' | 'delete' | 'patch';
const ROUTES: ReadonlyArray<readonly [Method, string]> = [
  ['get', '/api/billing/payment-method'],
  ['post', '/api/billing/payment-method'],
  ['delete', '/api/billing/payment-method'],
  ['patch', '/api/billing/subscription/auto-renew'],
];

function call(method: Method, url: string, token: string, body: object = {}) {
  return request(app)[method](url).set(cookie(token)).send(body);
}

const validBody = (cardToken = 'tok_test_routes_ok'): object => ({
  cardToken,
  recurringAuthorizationVersion: env.LEGAL_RECURRING_VERSION,
});

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetStub();
});

describe('/api/billing/payment-method and auto-renew — access (CA 9)', () => {
  it('an admin who is not the principal and a superadmin → 403 on the four routes', async () => {
    const { tenantId } = await createTenantWithPrincipal();
    const other = await crearUsuario(tenantId, { esPrincipal: false });
    const adminToken = tokenFor(other.id, tenantId);
    const superToken = jwt.sign(
      { sub: '507f1f77bcf86cd799439011', tenantId: null, email: 's@s.com', nombre: 'S', rol: 'superadmin', activo: true },
      SECRET,
      { expiresIn: '1h' },
    );
    for (const [method, url] of ROUTES) {
      expect((await call(method, url, adminToken)).status, `${method} ${url}`).toBe(403);
      expect((await call(method, url, superToken)).status, `${method} ${url}`).toBe(403);
    }
  });

  it.each(['vencida', 'sin_plan'] as const)('a %s (blocked) tenant never gets 402', async (estado) => {
    const { tenantId, token } = await createTenantWithPrincipal('prueba');
    await setSubscriptionState(tenantId, { estado, vigenciaHasta: new Date(Date.now() - DAY_MS) });
    for (const [method, url] of ROUTES) {
      const body = method === 'patch' ? { enabled: false } : method === 'post' ? validBody() : {};
      expect((await call(method, url, token, body)).status, `${method} ${url}`).not.toBe(402);
    }
  });
});

describe('/api/billing/payment-method — behaviour (CA 5, 7, 8)', () => {
  it('POST with an extra key or without cardToken → 400', async () => {
    const { token } = await createTenantWithPrincipal();
    expect((await call('post', '/api/billing/payment-method', token, { ...validBody(), tenantId: 'x' })).status).toBe(400);
    expect(
      (await call('post', '/api/billing/payment-method', token, { recurringAuthorizationVersion: 'v' })).status,
    ).toBe(400);
  });

  it('201 save, 200 read, 204 delete, then 404', async () => {
    const { token } = await createTenantWithPrincipal();
    const saved = await call('post', '/api/billing/payment-method', token, validBody());
    expect(saved.status).toBe(201);
    expect(saved.body).toMatchObject({ brand: 'VISA', last4: '4242' });
    expect(saved.body).not.toHaveProperty('providerPaymentSourceId');

    const read = await call('get', '/api/billing/payment-method', token);
    expect(read.status).toBe(200);
    expect(read.body.card.last4).toBe('4242');
    expect(read.body.legal.recurring.version).toBe(env.LEGAL_RECURRING_VERSION);
    expect(JSON.stringify(read.body)).not.toMatch(/stub_acceptance_token|providerPaymentSourceId|acceptance"/);

    expect((await call('delete', '/api/billing/payment-method', token)).status).toBe(204);
    expect((await call('delete', '/api/billing/payment-method', token)).status).toBe(404);
  });

  it('PATCH auto-renew: 409 without a card, 200 with one; strict body', async () => {
    const t = await renewalReadyTenant(new Date(Date.now() + 20 * DAY_MS), { card: false, autoRenew: false });
    expect((await call('patch', '/api/billing/subscription/auto-renew', t.token, { enabled: true })).status).toBe(409);
    await call('post', '/api/billing/payment-method', t.token, validBody());
    const on = await call('patch', '/api/billing/subscription/auto-renew', t.token, { enabled: true });
    expect(on.status).toBe(200);
    expect(on.body.autoRenew).toBe(true);
    expect(on.body.renewal).toHaveProperty('nextChargeAt');
    expect(
      (await call('patch', '/api/billing/subscription/auto-renew', t.token, { enabled: true, x: 1 })).status,
    ).toBe(400);
  });

  it('429 after RATE_LIMIT_PAYMENT_METHOD_MAX POSTs of the same tenant (key from the token)', async () => {
    const { token } = await createTenantWithPrincipal();
    const statuses: number[] = [];
    for (let i = 0; i <= env.RATE_LIMIT_PAYMENT_METHOD_MAX; i += 1) {
      statuses.push((await call('post', '/api/billing/payment-method', token, {})).status);
    }
    expect(statuses.at(-1)).toBe(429);
    expect(statuses.slice(0, -1).every((s) => s === 400)).toBe(true);
    // Another tenant is not affected.
    const other = await createTenantWithPrincipal();
    expect((await call('post', '/api/billing/payment-method', other.token, {})).status).toBe(400);
    expect(await PaymentMethod.countDocuments({})).toBe(0);
  });
});
