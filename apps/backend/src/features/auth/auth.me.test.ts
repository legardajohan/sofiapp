import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { UserModel } from '../users/user.model.js';
import { crearUsuario, llamar, tokenDe, SECRET } from '../users/user.test-helpers.js';
import {
  createTenantWithPrincipal,
  setSubscriptionState,
} from '../billing/billing.test-helpers.js';

vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));

const { default: app } = await import('../../app.js');

const DAY = 86_400_000;
const ME = '/api/auth/me';

describe('GET /api/auth/me — subscriptionRequired (ADR 0025 §6)', () => {
  const blockedCases: Array<[string, 'activo' | 'suspendido', (t: string) => Promise<void>]> = [
    ['sin_plan', 'activo', async () => undefined],
    ['vencida', 'activo', (t) => setSubscriptionState(t, { estado: 'vencida', vigenciaHasta: new Date(Date.now() + DAY) })],
    ['activa with a past validity', 'activo', (t) => setSubscriptionState(t, { estado: 'activa', vigenciaHasta: new Date(Date.now() - DAY) })],
    ['suspendido', 'suspendido', (t) => setSubscriptionState(t, { estado: 'activa', vigenciaHasta: new Date(Date.now() + DAY) })],
  ];

  it.each(blockedCases)('%s → 200 with subscriptionRequired true', async (_n, status, arrange) => {
    const { tenantId, token, principalId } = await createTenantWithPrincipal(status);
    await arrange(tenantId);
    const res = await request(app).get(ME).set('Cookie', `token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.subscriptionRequired).toBe(true);
    expect(res.body).toMatchObject({ sub: principalId, tenantId, esPrincipal: true });
  });

  it('enabled tenant → false, for the principal and for a non-principal user alike', async () => {
    const { tenantId, token } = await createTenantWithPrincipal('activo');
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: new Date(Date.now() + DAY) });
    const other = await crearUsuario(tenantId, { rolEmpresa: 'asesor' });
    const main = await request(app).get(ME).set('Cookie', `token=${token}`);
    const advisor = await request(app).get(ME).set('Cookie', `token=${tokenDe(other)}`);
    expect(main.status).toBe(200);
    expect(main.body.subscriptionRequired).toBe(false);
    expect(advisor.body.subscriptionRequired).toBe(false);
    expect(advisor.body.esPrincipal).toBe(false);
  });

  it('a non-principal user of a blocked tenant sees true', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const other = await crearUsuario(tenantId, { rolEmpresa: 'asesor' });
    const res = await request(app).get(ME).set('Cookie', `token=${tokenDe(other)}`);
    expect(res.status).toBe(200);
    expect(res.body.subscriptionRequired).toBe(true);
  });

  it('superadmin → false', async () => {
    const root = await UserModel.create({
      tenantId: null,
      nombre: 'Root',
      email: `root-${Date.now()}@t.com`,
      passwordHash: 'hash',
      rol: 'superadmin',
      activo: true,
    });
    const token = jwt.sign({ sub: root._id.toString(), tenantId: null, rol: 'superadmin' }, SECRET, { expiresIn: '1h' });
    const res = await request(app).get(ME).set('Cookie', `token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.subscriptionRequired).toBe(false);
  });

  it('POST /api/auth/login does not carry the field', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await crearUsuario(tenantId, { email: 'login-gating@t.com', password: 'actual-123' });
    const res = await request(app).post('/api/auth/login').send({ email: 'login-gating@t.com', password: 'actual-123' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('subscriptionRequired');
  });

  it('with an expired plan, password change and logout still work (204)', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await setSubscriptionState(tenantId, { estado: 'vencida', vigenciaHasta: new Date(Date.now() - DAY) });
    const u = await crearUsuario(tenantId, { password: 'actual-123' });
    const pwd = await llamar(app, 'patch', '/api/auth/me/password', tokenDe(u), {
      actual: 'actual-123',
      nueva: 'nueva-1234',
    });
    expect(pwd.status).toBe(204);
    const out = await llamar(app, 'post', '/api/auth/logout', tokenDe(u, 5));
    expect(out.status).toBe(204);
  });
});
