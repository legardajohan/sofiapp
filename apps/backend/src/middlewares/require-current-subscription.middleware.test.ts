import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../app.js';
import { UserModel } from '../features/users/user.model.js';
import { crearUsuario, tokenDe } from '../features/users/user.test-helpers.js';
import * as enablement from '../features/billing/tenant-enablement.service.js';
import { activateSubscriptionManually } from '../features/billing/subscription.service.js';
import {
  cookie,
  createPayablePlan,
  createTenantWithPrincipal,
  setSubscriptionState,
  tokenFor,
} from '../features/billing/billing.test-helpers.js';

const DAY = 86_400_000;
const BLOCKED_BODY = { code: 'SUBSCRIPTION_REQUIRED', message: 'Tu empresa no tiene un plan activo.' };

const getTags = (token: string) => request(app).get('/api/tags').set(cookie(token));

describe('requireCurrentSubscription (ADR 0025)', () => {
  const blockedCases: Array<[string, (tenantId: string) => Promise<void>]> = [
    ['sin_plan', async () => undefined],
    ['vencida', (t) => setSubscriptionState(t, { estado: 'vencida', vigenciaHasta: new Date(Date.now() + DAY) })],
    ['activa with a past validity', (t) => setSubscriptionState(t, { estado: 'activa', vigenciaHasta: new Date(Date.now() - DAY) })],
  ];

  it.each(blockedCases)('%s → 402 with the exact body', async (_name, arrange) => {
    const { tenantId, token } = await createTenantWithPrincipal('activo');
    await arrange(tenantId);
    const res = await getTags(token);
    expect(res.status).toBe(402);
    expect(res.body).toEqual(BLOCKED_BODY);
  });

  it('suspendido tenant with a current plan → 402', async () => {
    const { tenantId, token } = await createTenantWithPrincipal('suspendido');
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: new Date(Date.now() + DAY) });
    const res = await getTags(token);
    expect(res.status).toBe(402);
    expect(res.body).toEqual(BLOCKED_BODY);
  });

  it('missing tenant → 402', async () => {
    const tenantId = new Types.ObjectId().toHexString();
    const user = await crearUsuario(tenantId, { esPrincipal: true });
    const res = await getTags(tokenFor(user.id, tenantId));
    expect(res.status).toBe(402);
  });

  it.each(['activo', 'prueba'] as const)('current plan on a %s tenant passes', async (status) => {
    const { tenantId, token } = await createTenantWithPrincipal(status);
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: new Date(Date.now() + DAY) });
    expect((await getTags(token)).status).toBe(200);
  });

  it('answers 402 before authorize: an unauthorized user gets 402 blocked and 403 enabled', async () => {
    const blocked = await createTenantWithPrincipal('activo');
    const enabled = await createTenantWithPrincipal('activo');
    await setSubscriptionState(enabled.tenantId, { estado: 'activa', vigenciaHasta: new Date(Date.now() + DAY) });
    const advisorOf = async (tenantId: string): Promise<string> => {
      const u = await crearUsuario(tenantId, { rolEmpresa: 'asesor' });
      return tokenDe(u);
    };
    const send = (token: string) =>
      request(app).post('/api/users').set(cookie(token)).send({ nombre: 'X', email: 'x@x.com' });
    expect((await send(await advisorOf(blocked.tenantId))).status).toBe(402);
    expect((await send(await advisorOf(enabled.tenantId))).status).toBe(403);
  });

  it('the tenant comes from the token, not from the body or the query', async () => {
    const blocked = await createTenantWithPrincipal('activo');
    const enabled = await createTenantWithPrincipal('activo');
    await setSubscriptionState(enabled.tenantId, { estado: 'activa', vigenciaHasta: new Date(Date.now() + DAY) });
    const viaQuery = await request(app)
      .get(`/api/tags?tenantId=${enabled.tenantId}`)
      .set(cookie(blocked.token));
    expect(viaQuery.status).toBe(402);
    const viaBody = await request(app)
      .post('/api/tags')
      .set(cookie(blocked.token))
      .send({ tenantId: enabled.tenantId, nombre: 'x' });
    expect(viaBody.status).toBe(402);
    // The enabled tenant's token is unaffected by the blocked one's id.
    const ok = await request(app).get(`/api/tags?tenantId=${blocked.tenantId}`).set(cookie(enabled.token));
    expect(ok.status).toBe(200);
  });

  it('POST /api/users on a sin_plan tenant → 402 and no user is created', async () => {
    const { tenantId, token } = await createTenantWithPrincipal('activo');
    const before = await UserModel.countDocuments({ tenantId });
    const res = await request(app)
      .post('/api/users')
      .set(cookie(token))
      .send({ nombre: 'Nuevo', email: 'nuevo@x.com', rolEmpresa: 'asesor', password: 'Passw0rd!123' });
    expect(res.status).toBe(402);
    expect(await UserModel.countDocuments({ tenantId })).toBe(before);
  });

  it('paying unblocks the same token on the next request', async () => {
    const { tenantId, token, principalId } = await createTenantWithPrincipal('activo');
    expect((await getTags(token)).status).toBe(402);
    const planId = await createPayablePlan();
    await activateSubscriptionManually(tenantId, planId, 'mensual', principalId);
    expect((await getTags(token)).status).toBe(200);
  });

  it('a DB error in the check → 500 and the controller does not run', async () => {
    const { token } = await createTenantWithPrincipal('activo');
    const spy = vi.spyOn(enablement, 'isTenantEnabled').mockRejectedValueOnce(new Error('db down'));
    const res = await getTags(token);
    spy.mockRestore();
    expect(res.status).toBe(500);
  });
});
