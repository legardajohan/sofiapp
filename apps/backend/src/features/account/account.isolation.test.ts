import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import { AI_DISCLOSURE_VERSION } from '@sofiapp/shared/account';
import { Notification } from '../notification/notification.model.js';
import { crearUsuario, tokenDe, type IUsuarioPrueba } from '../users/user.test-helpers.js';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { AiConsent } from './ai-consent.model.js';
import { AccountDeletionRequest } from './deletion-request.model.js';
import { getAiConsentStatus, getPendingDeletionRequest, completeDeletionRequests } from './account.service.js';

// MOB-05 (criterion 13): consents and deletion requests never cross tenants.
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));

const { default: app } = await import('../../app.js');

async function tenantWithUsers(): Promise<{ tenantId: string; principal: IUsuarioPrueba; asesor: IUsuarioPrueba }> {
  const tenantId = new Types.ObjectId().toString();
  await enableTenantForTest(tenantId);
  const principal = await crearUsuario(tenantId, { esPrincipal: true });
  const asesor = await crearUsuario(tenantId, { rolEmpresa: 'asesor' });
  return { tenantId, principal, asesor };
}

describe('account — multi-tenant isolation', () => {
  it("an acceptance in A is invisible from B, even for the same userId", async () => {
    const a = await tenantWithUsers();
    const b = await tenantWithUsers();
    await request(app)
      .post('/api/account/ai-consent')
      .set('Authorization', `Bearer ${tokenDe(a.asesor)}`)
      .send({ textVersion: AI_DISCLOSURE_VERSION, platform: 'ios', appVersion: '1.0.0' });

    const fromB = await getAiConsentStatus(b.tenantId, a.asesor.id);
    expect(fromB.acceptedVersion).toBeNull();
    const fromA = await getAiConsentStatus(a.tenantId, a.asesor.id);
    expect(fromA.acceptedVersion).toBe(AI_DISCLOSURE_VERSION);

    const doc = await AiConsent.findOne({ userId: new Types.ObjectId(a.asesor.id) }).lean();
    expect(doc?.tenantId.toString()).toBe(a.tenantId);
  });

  it("A's request is not read, listed, dismissed or completed from B", async () => {
    const a = await tenantWithUsers();
    const b = await tenantWithUsers();
    const created = await request(app)
      .post('/api/account/deletion-request')
      .set('Authorization', `Bearer ${tokenDe(a.asesor)}`);
    expect(created.status).toBe(201);
    const requestId = created.body.id as string;

    expect(await getPendingDeletionRequest(b.tenantId, a.asesor.id)).toBeNull();

    const list = await request(app).get('/api/users/deletion-requests').set('Authorization', `Bearer ${tokenDe(b.principal)}`);
    expect(list.status).toBe(200);
    expect(list.body).toEqual([]);

    const dismiss = await request(app)
      .patch(`/api/users/deletion-requests/${requestId}/dismiss`)
      .set('Authorization', `Bearer ${tokenDe(b.principal)}`);
    expect(dismiss.status).toBe(404);

    await completeDeletionRequests(b.tenantId, a.asesor.id, b.principal.id);
    const doc = await AccountDeletionRequest.findById(requestId).lean();
    expect(doc?.status).toBe('pending');
    expect(doc?.tenantId.toString()).toBe(a.tenantId);
  });

  it("the notification of A's request only reaches A's users", async () => {
    const a = await tenantWithUsers();
    const b = await tenantWithUsers();
    await request(app).post('/api/account/deletion-request').set('Authorization', `Bearer ${tokenDe(a.asesor)}`);

    const toB = await Notification.countDocuments({
      tenantId: new Types.ObjectId(b.tenantId),
      tipo: 'account_deletion_request',
    });
    expect(toB).toBe(0);
    const toBPrincipal = await Notification.countDocuments({ userId: new Types.ObjectId(b.principal.id) });
    expect(toBPrincipal).toBe(0);
    const toA = await Notification.find({ tenantId: new Types.ObjectId(a.tenantId), tipo: 'account_deletion_request' }).lean();
    expect(toA.map((n) => n.userId.toString())).toEqual([a.principal.id]);
  });
});
