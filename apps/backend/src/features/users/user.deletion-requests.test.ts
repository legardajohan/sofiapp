import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import { AccountDeletionRequest } from '../account/deletion-request.model.js';
import { AuditEvent } from '../audit/audit.model.js';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { crearUsuario, llamar, tokenDe, type IUsuarioPrueba } from './user.test-helpers.js';

// MOB-05 (criterion 8): administrators list, dismiss and complete deletion requests.
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));
vi.mock('../../realtime/internal-bus.js', async (orig) => ({
  ...(await orig<typeof import('../../realtime/internal-bus.js')>()),
  publicarSesionRevocada: vi.fn(),
}));

const { default: app } = await import('../../app.js');

interface IFixture {
  tenantId: string;
  principal: IUsuarioPrueba;
  asesor: IUsuarioPrueba;
  requestId: string;
}

async function fixture(): Promise<IFixture> {
  const tenantId = new Types.ObjectId().toString();
  await enableTenantForTest(tenantId);
  const principal = await crearUsuario(tenantId, { esPrincipal: true });
  const asesor = await crearUsuario(tenantId, { rolEmpresa: 'asesor', nombre: 'Ana', email: `ana-${tenantId}@t.com` });
  const res = await request(app).post('/api/account/deletion-request').set('Authorization', `Bearer ${tokenDe(asesor)}`);
  expect(res.status).toBe(201);
  return { tenantId, principal, asesor, requestId: res.body.id as string };
}

describe('GET /api/users/deletion-requests', () => {
  it('lists pending requests with who asked', async () => {
    const f = await fixture();
    const res = await llamar(app, 'get', '/api/users/deletion-requests', tokenDe(f.principal));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({
        id: f.requestId,
        status: 'pending',
        userId: f.asesor.id,
        userName: 'Ana',
        userEmail: `ana-${f.tenantId}@t.com`,
        companyRole: 'asesor',
      }),
    ]);
  });

  it('only administrators: an advisor or a coordinator → 403', async () => {
    const f = await fixture();
    const coordinador = await crearUsuario(f.tenantId, { rolEmpresa: 'coordinador' });
    expect((await llamar(app, 'get', '/api/users/deletion-requests', tokenDe(f.asesor))).status).toBe(403);
    expect((await llamar(app, 'get', '/api/users/deletion-requests', tokenDe(coordinador))).status).toBe(403);
    const dismiss = await llamar(app, 'patch', `/api/users/deletion-requests/${f.requestId}/dismiss`, tokenDe(coordinador));
    expect(dismiss.status).toBe(403);
  });
});

describe('PATCH /api/users/deletion-requests/:id/dismiss', () => {
  it('dismisses a pending request once; then it is gone from the list', async () => {
    const f = await fixture();
    const t = tokenDe(f.principal);
    const res = await llamar(app, 'patch', `/api/users/deletion-requests/${f.requestId}/dismiss`, t);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: f.requestId, status: 'dismissed' });
    expect((await llamar(app, 'patch', `/api/users/deletion-requests/${f.requestId}/dismiss`, t)).status).toBe(404);
    expect((await llamar(app, 'get', '/api/users/deletion-requests', t)).body).toEqual([]);
    expect(await AuditEvent.findOne({ accion: 'account.deletion_dismissed', entidadId: f.asesor.id }).lean()).not.toBeNull();
  });

  it('a malformed id → 400', async () => {
    const f = await fixture();
    expect((await llamar(app, 'patch', '/api/users/deletion-requests/nope/dismiss', tokenDe(f.principal))).status).toBe(400);
  });
});

describe('AUTH-05 deletion completes the request', () => {
  it('deleting the user marks the pending request as completed', async () => {
    const f = await fixture();
    const res = await llamar(app, 'delete', `/api/users/${f.asesor.id}`, tokenDe(f.principal));
    expect(res.status).toBe(200);
    const doc = await AccountDeletionRequest.findById(f.requestId).lean();
    expect(doc?.status).toBe('completed');
    expect(doc?.resolvedBy?.toString()).toBe(f.principal.id);
  });

  it('deactivating the user leaves the request pending', async () => {
    const f = await fixture();
    const res = await llamar(app, 'patch', `/api/users/${f.asesor.id}/estado`, tokenDe(f.principal), { activo: false });
    expect([200, 204]).toContain(res.status);
    expect((await AccountDeletionRequest.findById(f.requestId).lean())?.status).toBe('pending');
  });
});
