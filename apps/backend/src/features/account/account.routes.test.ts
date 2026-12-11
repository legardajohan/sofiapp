import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import { AI_DISCLOSURE_VERSION } from '@sofiapp/shared/account';
import { AuditEvent } from '../audit/audit.model.js';
import { Notification } from '../notification/notification.model.js';
import { crearUsuario, tokenDe, type IUsuarioPrueba, type OpcionesUsuario } from '../users/user.test-helpers.js';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { AiConsent } from './ai-consent.model.js';
import { AccountDeletionRequest } from './deletion-request.model.js';

// MOB-05: AI consent (criterion 6) and account deletion request (criteria 7 and 8).
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));
vi.mock('../../realtime/internal-bus.js', async (orig) => ({
  ...(await orig<typeof import('../../realtime/internal-bus.js')>()),
  publicarSesionRevocada: vi.fn(),
}));

const { default: app } = await import('../../app.js');
const { publishRealtime } = await import('../../realtime/realtime.publisher.js');

const CONSENT = { textVersion: AI_DISCLOSURE_VERSION, platform: 'android', appVersion: '1.0.0' };

async function newTenant(): Promise<string> {
  const tenantId = new Types.ObjectId().toString();
  await enableTenantForTest(tenantId);
  return tenantId;
}

async function userIn(tenantId: string, opts: OpcionesUsuario = {}): Promise<IUsuarioPrueba> {
  return crearUsuario(tenantId, opts);
}

const bearer = (u: IUsuarioPrueba): string => `Bearer ${tokenDe(u)}`;

function getConsent(u: IUsuarioPrueba): request.Test {
  return request(app).get('/api/account/ai-consent').set('Authorization', bearer(u));
}

function postConsent(u: IUsuarioPrueba, body: Record<string, unknown> = CONSENT): request.Test {
  return request(app).post('/api/account/ai-consent').set('Authorization', bearer(u)).send(body);
}

function requestDeletion(u: IUsuarioPrueba): request.Test {
  return request(app).post('/api/account/deletion-request').set('Authorization', bearer(u));
}

describe('AI consent (criterion 6)', () => {
  it('without an acceptance reports the current version and nothing accepted', async () => {
    const u = await userIn(await newTenant(), { rolEmpresa: 'asesor' });
    const res = await getConsent(u);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ currentVersion: AI_DISCLOSURE_VERSION, acceptedVersion: null, acceptedAt: null });
  });

  it('accepting stores date and version; accepting again keeps the first date', async () => {
    const u = await userIn(await newTenant(), { rolEmpresa: 'asesor' });
    const first = await postConsent(u);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ currentVersion: AI_DISCLOSURE_VERSION, acceptedVersion: AI_DISCLOSURE_VERSION });
    expect(typeof first.body.acceptedAt).toBe('string');

    const again = await postConsent(u, { ...CONSENT, appVersion: '1.1.0' });
    expect(again.status).toBe(200);
    expect(again.body.acceptedAt).toBe(first.body.acceptedAt);

    const docs = await AiConsent.find({ userId: new Types.ObjectId(u.id) }).lean();
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ textVersion: AI_DISCLOSURE_VERSION, platform: 'android', appVersion: '1.0.0' });
    expect(docs[0]?.tenantId.toString()).toBe(u.tenantId);

    expect((await getConsent(u)).body.acceptedVersion).toBe(AI_DISCLOSURE_VERSION);
  });

  it('an older text version → 409; bad body → 400', async () => {
    const u = await userIn(await newTenant());
    expect((await postConsent(u, { ...CONSENT, textVersion: '2000-01-01' })).status).toBe(409);
    expect((await postConsent(u, { ...CONSENT, appVersion: 'latest' })).status).toBe(400);
    expect((await postConsent(u, { ...CONSENT, tenantId: new Types.ObjectId().toString() })).status).toBe(400);
  });

  it('a company that is not enabled → 402', async () => {
    const u = await userIn(new Types.ObjectId().toString());
    const res = await getConsent(u);
    expect(res.status).toBe(402);
    expect(res.body.code).toBe('SUBSCRIPTION_REQUIRED');
  });
});

describe('POST /api/account/deletion-request (criteria 7 and 8)', () => {
  it('creates the request (201), repeating it returns the same one (200)', async () => {
    const tenantId = await newTenant();
    await userIn(tenantId, { esPrincipal: true });
    const u = await userIn(tenantId, { rolEmpresa: 'asesor', nombre: 'Ana Asesora' });

    const first = await requestDeletion(u);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ status: 'pending' });

    const again = await requestDeletion(u);
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(first.body.id);
    expect(await AccountDeletionRequest.countDocuments({ userId: new Types.ObjectId(u.id) })).toBe(1);

    const pending = await request(app).get('/api/account/deletion-request').set('Authorization', bearer(u));
    expect(pending.status).toBe(200);
    expect(pending.body.id).toBe(first.body.id);

    const audit = await AuditEvent.findOne({ accion: 'account.deletion_requested', entidadId: u.id }).lean();
    expect(audit).not.toBeNull();
  });

  it('without a request the GET returns null', async () => {
    const u = await userIn(await newTenant(), { rolEmpresa: 'asesor' });
    const res = await request(app).get('/api/account/deletion-request').set('Authorization', bearer(u));
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it('the principal user cannot request it: 403 telling to contact SofiApp', async () => {
    const principal = await userIn(await newTenant(), { esPrincipal: true });
    const res = await requestDeletion(principal);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/usuario principal/);
    expect(await AccountDeletionRequest.countDocuments({ userId: new Types.ObjectId(principal.id) })).toBe(0);
  });

  it('notifies active administrators and the principal once each, never the requester', async () => {
    const tenantId = await newTenant();
    const principal = await userIn(tenantId, { esPrincipal: true });
    const admin = await userIn(tenantId, { rolEmpresa: 'administrador' });
    const inactiveAdmin = await userIn(tenantId, { rolEmpresa: 'administrador', activo: false });
    const coordinator = await userIn(tenantId, { rolEmpresa: 'coordinador' });
    const requester = await userIn(tenantId, { rolEmpresa: 'administrador', nombre: 'Saliente' });

    expect((await requestDeletion(requester)).status).toBe(201);

    const notes = await Notification.find({ tipo: 'account_deletion_request' }).lean();
    const recipients = notes.filter((n) => n.tenantId.toString() === tenantId).map((n) => n.userId.toString());
    expect(recipients.sort()).toEqual([principal.id, admin.id].sort());
    expect(recipients).not.toContain(inactiveAdmin.id);
    expect(recipients).not.toContain(coordinator.id);
    expect(recipients).not.toContain(requester.id);
    const note = notes.find((n) => n.userId.toString() === admin.id);
    expect(note).toMatchObject({ conversacionId: null, mensaje: 'Saliente solicitó eliminar su cuenta' });
  });

  it('pushes the bell live to each recipient only (notification:new)', async () => {
    const tenantId = await newTenant();
    const principal = await userIn(tenantId, { esPrincipal: true });
    const admin = await userIn(tenantId, { rolEmpresa: 'administrador' });
    const requester = await userIn(tenantId, { rolEmpresa: 'asesor', nombre: 'Saliente' });
    vi.mocked(publishRealtime).mockClear();

    expect((await requestDeletion(requester)).status).toBe(201);

    const events = vi.mocked(publishRealtime).mock.calls.map(([evt]) => evt);
    expect(events).toHaveLength(2);
    expect(events.map((e) => (e.type === 'notification:new' ? e.targetUserId : null)).sort()).toEqual(
      [principal.id, admin.id].sort(),
    );
    expect(events[0]).toMatchObject({
      type: 'notification:new',
      tenantId,
      notificationType: 'account_deletion_request',
      message: 'Saliente solicitó eliminar su cuenta',
    });
  });

  it('the notification is served with conversacionId null', async () => {
    const tenantId = await newTenant();
    const principal = await userIn(tenantId, { esPrincipal: true });
    const u = await userIn(tenantId, { rolEmpresa: 'asesor' });
    await requestDeletion(u);
    const res = await request(app).get('/api/notifications').set('Authorization', bearer(principal));
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({ tipo: 'account_deletion_request', conversacionId: null });
  });

  it('a company that is not enabled → 402 (D9)', async () => {
    const u = await userIn(new Types.ObjectId().toString(), { rolEmpresa: 'asesor' });
    expect((await requestDeletion(u)).status).toBe(402);
  });
});
