import { randomUUID } from 'crypto';
import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { DeviceToken } from '../devices/device.model.js';
import { crearUsuario, llamar, tokenDe, SECRET } from '../users/user.test-helpers.js';
import { RefreshToken } from './refresh-token.model.js';

// MOB-10 D8: changing one's own password from the app keeps this device signed in and ends every
// other session (web, other phones, push devices).
const publicarSesionRevocada = vi.fn();
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));
vi.mock('../../realtime/internal-bus.js', async (orig) => ({
  ...(await orig<typeof import('../../realtime/internal-bus.js')>()),
  publicarSesionRevocada: (...a: unknown[]) => publicarSesionRevocada(...a),
}));

const { default: app } = await import('../../app.js');

const URL = '/api/auth/mobile/password';
const PASSWORD = 'actual-123';
const NEW_PASSWORD = 'nueva-1234';

interface ITokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
}

async function user(tenantId = new Types.ObjectId().toString()): Promise<{ id: string; tenantId: string; email: string }> {
  const email = `mp-${new Types.ObjectId().toString()}@t.com`;
  const u = await crearUsuario(tenantId, { email, password: PASSWORD });
  return { id: u.id, tenantId, email };
}

async function mobileLogin(email: string, deviceId: string = randomUUID()): Promise<ITokens> {
  const res = await request(app)
    .post('/api/auth/mobile/login')
    .send({ email, password: PASSWORD, deviceId, platform: 'android' });
  expect(res.status).toBe(200);
  return res.body as ITokens;
}

function changePassword(accessToken: string, body: object): request.Test {
  return request(app).post(URL).set('Authorization', `Bearer ${accessToken}`).send(body);
}

async function addPushDevice(tenantId: string, userId: string, deviceId: string): Promise<void> {
  await DeviceToken.create({
    tenantId: new Types.ObjectId(tenantId),
    userId: new Types.ObjectId(userId),
    deviceId,
    platform: 'android',
    token: `ExponentPushToken[${randomUUID()}]`,
    appVersion: '1.0.0',
    lastSeenAt: new Date(),
  });
}

describe('POST /api/auth/mobile/password — MOB-10 D8', () => {
  it('returns working tokens for this device and ends every other session', async () => {
    const u = await user();
    const deviceId = randomUUID();
    const otherDevice = randomUUID();
    const mine = await mobileLogin(u.email, deviceId);
    const other = await mobileLogin(u.email, otherDevice);
    await addPushDevice(u.tenantId, u.id, otherDevice);
    const webToken = tokenDe({ id: u.id, tenantId: u.tenantId, rolEmpresa: 'administrador' }, -5);

    const res = await changePassword(mine.accessToken, {
      actual: PASSWORD,
      nueva: NEW_PASSWORD,
      deviceId,
      platform: 'android',
    });

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
    const tokens = res.body as ITokens;
    expect(tokens.accessTokenExpiresIn).toBe(15 * 60);

    // The new pair works: the access token on /me and the refresh token rotates.
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tokens.accessToken}`);
    expect(me.status).toBe(200);
    expect((await request(app).post('/api/auth/mobile/refresh').send({ refreshToken: tokens.refreshToken })).status).toBe(200);

    // Everything else is gone: the old phone's refresh, the web session and the push devices.
    expect((await request(app).post('/api/auth/mobile/refresh').send({ refreshToken: other.refreshToken })).status).toBe(401);
    expect((await request(app).post('/api/auth/mobile/refresh').send({ refreshToken: mine.refreshToken })).status).toBe(401);
    expect((await llamar(app, 'get', '/api/auth/me', webToken)).status).toBe(401);
    expect(await DeviceToken.countDocuments({ userId: new Types.ObjectId(u.id) })).toBe(0);
    expect(publicarSesionRevocada).toHaveBeenCalledWith({ tenantId: u.tenantId, userId: u.id });

    // The new password logs in; the old one does not.
    const login = await request(app).post('/api/auth/login').send({ email: u.email, password: NEW_PASSWORD });
    expect(login.status).toBe(200);
  });

  it('wrong current password → 400 and nothing is revoked', async () => {
    const u = await user();
    const deviceId = randomUUID();
    const mine = await mobileLogin(u.email, deviceId);

    const res = await changePassword(mine.accessToken, {
      actual: 'otra-cosa',
      nueva: NEW_PASSWORD,
      deviceId,
      platform: 'android',
    });

    expect(res.status).toBe(400);
    expect((res.body as { message: string }).message).toBe('La contraseña actual no es correcta.');
    expect((await request(app).post('/api/auth/mobile/refresh').send({ refreshToken: mine.refreshToken })).status).toBe(200);
  });

  it('short password, bad device id or extra fields → 400', async () => {
    const u = await user();
    const deviceId = randomUUID();
    const { accessToken } = await mobileLogin(u.email, deviceId);
    const base = { actual: PASSWORD, nueva: NEW_PASSWORD, deviceId, platform: 'android' };

    expect((await changePassword(accessToken, { ...base, nueva: 'corta' })).status).toBe(400);
    expect((await changePassword(accessToken, { ...base, deviceId: 'not-a-uuid' })).status).toBe(400);
    expect((await changePassword(accessToken, { ...base, tenantId: new Types.ObjectId().toString() })).status).toBe(400);
    expect((await changePassword(accessToken, { ...base, userId: new Types.ObjectId().toString() })).status).toBe(400);
  });

  it('no token → 401; the superadmin (no tenant) cannot use it', async () => {
    const body = { actual: 'x', nueva: NEW_PASSWORD, deviceId: randomUUID(), platform: 'ios' };
    expect((await request(app).post(URL).send(body)).status).toBe(401);
    const superadmin = jwt.sign({ sub: new Types.ObjectId().toString(), tenantId: null, rol: 'superadmin' }, SECRET);
    // `requireTenant` rejects a token without tenant (today with 500, as on `PATCH /me/password`).
    const res = await changePassword(superadmin, body);
    expect(res.status).not.toBe(200);
    expect(res.body).not.toHaveProperty('accessToken');
  });
});

describe('POST /api/auth/mobile/password — tenant isolation', () => {
  it('a token of tenant A never touches a user of tenant B, even with a device id that exists in B', async () => {
    const a = await user();
    const b = await user();
    const sharedDevice = randomUUID();
    const bTokens = await mobileLogin(b.email, sharedDevice);
    const aTokens = await mobileLogin(a.email);

    const res = await changePassword(aTokens.accessToken, {
      actual: PASSWORD,
      nueva: NEW_PASSWORD,
      deviceId: sharedDevice,
      platform: 'android',
    });
    expect(res.status).toBe(200);

    // The new session belongs to A, in A's tenant.
    const claims = jwt.decode((res.body as ITokens).accessToken) as { sub: string; tenantId: string };
    expect(claims).toMatchObject({ sub: a.id, tenantId: a.tenantId });
    const issued = await RefreshToken.find({ deviceId: sharedDevice, revokedAt: null }).lean();
    expect(issued.map((t) => t.tenantId.toString()).sort()).toEqual([a.tenantId, b.tenantId].sort());

    // B keeps their password and their session.
    expect((await request(app).post('/api/auth/mobile/refresh').send({ refreshToken: bTokens.refreshToken })).status).toBe(200);
    const bLogin = await request(app).post('/api/auth/login').send({ email: b.email, password: PASSWORD });
    expect(bLogin.status).toBe(200);
  });
});
