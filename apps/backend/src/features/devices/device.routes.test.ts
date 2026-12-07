import { randomUUID } from 'crypto';
import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import { crearUsuario, tokenDe, type IUsuarioPrueba } from '../users/user.test-helpers.js';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { DeviceToken } from './device.model.js';

// MOB-02: device registration for push (CA-3, CA-4, CA-5 logout).
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));
vi.mock('../../realtime/internal-bus.js', async (orig) => ({
  ...(await orig<typeof import('../../realtime/internal-bus.js')>()),
  publicarSesionRevocada: vi.fn(),
}));

const { default: app } = await import('../../app.js');

const PASSWORD = 'secret-123';

function expoToken(): string {
  return `ExponentPushToken[${randomUUID()}]`;
}

function body(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { deviceId: randomUUID(), platform: 'android', token: expoToken(), appVersion: '1.0.0', ...overrides };
}

function register(u: IUsuarioPrueba, payload: Record<string, unknown>): request.Test {
  return request(app).post('/api/devices').set('Authorization', `Bearer ${tokenDe(u)}`).send(payload);
}

function remove(u: IUsuarioPrueba, deviceId: string): request.Test {
  return request(app).delete(`/api/devices/${deviceId}`).set('Authorization', `Bearer ${tokenDe(u)}`);
}

async function newUser(tenantId = new Types.ObjectId().toString()): Promise<IUsuarioPrueba> {
  await enableTenantForTest(tenantId);
  return crearUsuario(tenantId);
}

describe('POST /api/devices (CA-3)', () => {
  it('registers the device of the token user and never returns the push token', async () => {
    const u = await newUser();
    const payload = body();
    const res = await register(u, payload);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ deviceId: payload['deviceId'], platform: 'android', appVersion: '1.0.0' });
    expect(res.body).not.toHaveProperty('token');

    const doc = await DeviceToken.findOne({ deviceId: payload['deviceId'] }).lean();
    expect(doc?.userId.toString()).toBe(u.id);
    expect(doc?.tenantId.toString()).toBe(u.tenantId);
  });

  it('registering the same device again updates it without duplicating', async () => {
    const u = await newUser();
    const first = body();
    await register(u, first);
    const newToken = expoToken();
    const res = await register(u, { ...first, token: newToken, appVersion: '1.1.0' });
    expect(res.status).toBe(200);

    const docs = await DeviceToken.find({ deviceId: first['deviceId'] }).lean();
    expect(docs).toHaveLength(1);
    expect(docs[0]?.token).toBe(newToken);
    expect(docs[0]?.appVersion).toBe('1.1.0');
  });

  it('a token registered by another user of the same tenant moves to the new user', async () => {
    const tenantId = new Types.ObjectId().toString();
    const a = await newUser(tenantId);
    const b = await newUser(tenantId);
    const token = expoToken();
    await register(a, body({ token }));
    const res = await register(b, body({ token }));
    expect(res.status).toBe(200);

    const docs = await DeviceToken.find({ token }).lean();
    expect(docs).toHaveLength(1);
    expect(docs[0]?.userId.toString()).toBe(b.id);
  });

  it('rejects unknown fields, a malformed token and a bad version (400)', async () => {
    const u = await newUser();
    expect((await register(u, { ...body(), userId: new Types.ObjectId().toString() })).status).toBe(400);
    expect((await register(u, { ...body(), tenantId: new Types.ObjectId().toString() })).status).toBe(400);
    expect((await register(u, body({ token: 'not-a-token' }))).status).toBe(400);
    expect((await register(u, body({ appVersion: 'v1' }))).status).toBe(400);
    expect((await register(u, body({ platform: 'web' }))).status).toBe(400);
  });

  it('an invalid Bearer gets 401; without Bearer nor CSRF the CSRF guard answers 403 first', async () => {
    const bad = await request(app).post('/api/devices').set('Authorization', 'Bearer nope').send(body());
    expect(bad.status).toBe(401);
    const none = await request(app).post('/api/devices').send(body());
    expect(none.status).toBe(403);
  });
});

describe('DELETE /api/devices/:deviceId (CA-4)', () => {
  it('removes the caller device and is idempotent', async () => {
    const u = await newUser();
    const payload = body();
    await register(u, payload);
    const deviceId = payload['deviceId'] as string;

    expect((await remove(u, deviceId)).status).toBe(204);
    expect(await DeviceToken.countDocuments({ deviceId })).toBe(0);
    expect((await remove(u, deviceId)).status).toBe(204);
  });

  it('never removes the device of another user', async () => {
    const tenantId = new Types.ObjectId().toString();
    const owner = await newUser(tenantId);
    const other = await newUser(tenantId);
    const payload = body();
    await register(owner, payload);

    expect((await remove(other, payload['deviceId'] as string)).status).toBe(204);
    expect(await DeviceToken.countDocuments({ deviceId: payload['deviceId'] })).toBe(1);
  });
});

describe('POST /api/auth/mobile/logout (CA-5)', () => {
  it('drops the push token of the device that logs out, not the others', async () => {
    const tenantId = new Types.ObjectId().toString();
    const email = `push-${new Types.ObjectId().toString()}@t.com`;
    await enableTenantForTest(tenantId);
    const u = await crearUsuario(tenantId, { email, password: PASSWORD });
    const deviceId = randomUUID();
    const login = await request(app)
      .post('/api/auth/mobile/login')
      .send({ email, password: PASSWORD, deviceId, platform: 'ios' });
    expect(login.status).toBe(200);
    const { accessToken, refreshToken } = login.body as { accessToken: string; refreshToken: string };

    await request(app)
      .post('/api/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(body({ deviceId, platform: 'ios' }))
      .expect(200);
    const otherDevice = body();
    await register(u, otherDevice);

    expect((await request(app).post('/api/auth/mobile/logout').send({ refreshToken })).status).toBe(204);
    expect(await DeviceToken.countDocuments({ deviceId })).toBe(0);
    expect(await DeviceToken.countDocuments({ deviceId: otherDevice['deviceId'] })).toBe(1);
  });
});

describe('/api/devices — tenant not enabled (ADR 0025 §3)', () => {
  it('answers 402 SUBSCRIPTION_REQUIRED and stores nothing', async () => {
    const u = await crearUsuario(new Types.ObjectId().toString());
    const payload = body();
    const res = await register(u, payload);
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ code: 'SUBSCRIPTION_REQUIRED' });
    expect(await DeviceToken.countDocuments({ deviceId: payload['deviceId'] })).toBe(0);
    expect((await remove(u, payload['deviceId'] as string)).status).toBe(402);
  });
});
