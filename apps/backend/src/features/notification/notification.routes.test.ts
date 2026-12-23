import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { crearUsuario, tokenDe } from '../users/user.test-helpers.js';
import { Notification } from './notification.model.js';

// MOB-10: `GET /api/notifications/unread-count` is validated like the rest of the feature and only
// counts the caller's notifications, in the caller's tenant.
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));

const { default: app } = await import('../../app.js');

async function adminIn(tenantId: string): Promise<{ id: string; token: string }> {
  const u = await crearUsuario(tenantId);
  return { id: u.id, token: tokenDe(u) };
}

async function unread(tenantId: string, userId: string, count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    await Notification.create({
      tenantId: new Types.ObjectId(tenantId),
      userId: new Types.ObjectId(userId),
      tipo: 'account_deletion_request',
      conversacionId: null,
      clienteResumen: 'Cliente',
      actorId: null,
      actorNombre: 'Sofi',
      mensaje: 'Solicitud',
      leidaAt: null,
    });
  }
}

function count(token: string, query = ''): request.Test {
  return request(app).get(`/api/notifications/unread-count${query}`).set('Authorization', `Bearer ${token}`);
}

describe('GET /api/notifications/unread-count — MOB-10', () => {
  it('counts only the caller’s notifications in the caller’s tenant', async () => {
    const tenantA = new Types.ObjectId().toString();
    const tenantB = new Types.ObjectId().toString();
    await enableTenantForTest(tenantA);
    await enableTenantForTest(tenantB);
    const me = await adminIn(tenantA);
    const colleague = await adminIn(tenantA);
    const other = await adminIn(tenantB);
    await unread(tenantA, me.id, 2);
    await unread(tenantA, colleague.id, 3);
    await unread(tenantB, other.id, 4);
    // Same user id in the other tenant: still not mine.
    await unread(tenantB, me.id, 5);

    const res = await count(me.token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 2 });
  });

  it('ignores query input: a userId in the query never changes whose count it is', async () => {
    const tenantId = new Types.ObjectId().toString();
    await enableTenantForTest(tenantId);
    const me = await adminIn(tenantId);
    const colleague = await adminIn(tenantId);
    await unread(tenantId, colleague.id, 3);

    const res = await count(me.token, `?userId=${colleague.id}&tenantId=${tenantId}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 0 });
  });
});
