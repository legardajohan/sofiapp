import { randomUUID } from 'crypto';
import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { UserModel } from '../users/user.model.js';
import { crearUsuario, SECRET } from '../users/user.test-helpers.js';
import { RefreshToken } from './refresh-token.model.js';

// MOB-01: mobile login, Bearer access, rotating refresh and revocation.
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));
vi.mock('../../realtime/internal-bus.js', async (orig) => ({
  ...(await orig<typeof import('../../realtime/internal-bus.js')>()),
  publicarSesionRevocada: vi.fn(),
}));

const { default: app } = await import('../../app.js');

const PASSWORD = 'secret-123';

interface IMobileBody {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
  user: { sub: string; tenantId: string };
}

async function mobileUser(opts: { email?: string } = {}): Promise<{ id: string; tenantId: string; email: string }> {
  const tenantId = new Types.ObjectId().toString();
  const email = opts.email ?? `m-${new Types.ObjectId().toString()}@t.com`;
  const u = await crearUsuario(tenantId, { email, password: PASSWORD });
  return { id: u.id, tenantId, email };
}

function mobileLogin(email: string, deviceId: string = randomUUID(), password = PASSWORD): request.Test {
  return request(app).post('/api/auth/mobile/login').send({ email, password, deviceId, platform: 'android' });
}

function refresh(refreshToken: string): request.Test {
  return request(app).post('/api/auth/mobile/refresh').send({ refreshToken });
}

async function loginOk(email: string, deviceId?: string): Promise<IMobileBody> {
  const res = await mobileLogin(email, deviceId);
  expect(res.status).toBe(200);
  return res.body as IMobileBody;
}

describe('POST /api/auth/login (web) — unchanged (CA-1)', () => {
  it('sets cookies and returns no tokens in the body', async () => {
    const u = await mobileUser();
    const res = await request(app).post('/api/auth/login').send({ email: u.email, password: PASSWORD });
    expect(res.status).toBe(200);
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    expect(cookies.some((c) => c.startsWith('token='))).toBe(true);
    expect(cookies.some((c) => c.startsWith('csrfToken='))).toBe(true);
    expect(res.body).not.toHaveProperty('accessToken');
    expect(res.body).not.toHaveProperty('refreshToken');
  });
});

describe('POST /api/auth/mobile/login (CA-2)', () => {
  it('returns tokens and session without cookies', async () => {
    const u = await mobileUser();
    const res = await mobileLogin(u.email);
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
    const body = res.body as IMobileBody;
    expect(typeof body.accessToken).toBe('string');
    expect(typeof body.refreshToken).toBe('string');
    expect(body.accessTokenExpiresIn).toBe(15 * 60);
    expect(body.user.sub).toBe(u.id);
    expect(body.user.tenantId).toBe(u.tenantId);
  });

  it('wrong password, inactive or deleted user → generic 401', async () => {
    const u = await mobileUser();
    expect((await mobileLogin(u.email, randomUUID(), 'otra-cosa')).status).toBe(401);
    await UserModel.updateOne({ _id: u.id }, { $set: { activo: false } });
    expect((await mobileLogin(u.email)).status).toBe(401);
    const d = await mobileUser();
    await UserModel.updateOne({ _id: d.id }, { $set: { eliminado: true } });
    expect((await mobileLogin(d.email)).status).toBe(401);
  });

  it('superadmin with valid credentials → 403', async () => {
    const bcrypt = await import('bcrypt');
    await UserModel.create({
      tenantId: null,
      nombre: 'Root',
      email: 'root@sofi.com',
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      rol: 'superadmin',
      activo: true,
    });
    expect((await mobileLogin('root@sofi.com')).status).toBe(403);
  });

  it('extra fields or a non-uuid deviceId → 400', async () => {
    const u = await mobileUser();
    const bad = await request(app)
      .post('/api/auth/mobile/login')
      .send({ email: u.email, password: PASSWORD, deviceId: 'abc', platform: 'android' });
    expect(bad.status).toBe(400);
    const extra = await request(app)
      .post('/api/auth/mobile/login')
      .send({ email: u.email, password: PASSWORD, deviceId: randomUUID(), platform: 'ios', tenantId: u.tenantId });
    expect(extra.status).toBe(400);
  });
});

describe('Bearer access (CA-3)', () => {
  it('GET /api/auth/me accepts Bearer', async () => {
    const u = await mobileUser();
    const { accessToken } = await loginOk(u.email);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
  });

  it('a mutating request with Bearer passes without CSRF; with cookie and no CSRF → 403', async () => {
    const u = await mobileUser();
    const { accessToken } = await loginOk(u.email);
    const body = { actual: 'otra-cosa', nueva: 'nueva-12345' };
    const withBearer = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(body);
    expect(withBearer.status).toBe(400); // reached the service: wrong current password

    const withCookie = await request(app)
      .patch('/api/auth/me/password')
      .set('Cookie', [`token=${accessToken}`])
      .send(body);
    expect(withCookie.status).toBe(403);
  });

  it('a malformed Authorization header never falls back to the cookie', async () => {
    const u = await mobileUser();
    const { accessToken } = await loginOk(u.email);
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Basic abc')
      .set('Cookie', [`token=${accessToken}`]);
    expect(res.status).toBe(401);
  });

  it('a refresh token used as Bearer → 401', async () => {
    const u = await mobileUser();
    const { refreshToken } = await loginOk(u.email);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${refreshToken}`);
    expect(res.status).toBe(401);
  });

  it('an access token revoked by ADR 0016 → 401 also by Bearer', async () => {
    const u = await mobileUser();
    const { accessToken } = await loginOk(u.email);
    const change = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ actual: PASSWORD, nueva: 'nueva-12345' });
    expect(change.status).toBe(204);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/mobile/refresh (CA-4, CA-5)', () => {
  it('returns a new pair; the old refresh no longer works', async () => {
    const u = await mobileUser();
    const first = await loginOk(u.email);
    const res = await refresh(first.refreshToken);
    expect(res.status).toBe(200);
    const next = res.body as IMobileBody;
    expect(next.refreshToken).not.toBe(first.refreshToken);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${next.accessToken}`);
    expect(me.status).toBe(200);
    expect((await refresh(next.refreshToken)).status).toBe(200);
  });

  it('reusing a used refresh → 401 and the whole family dies', async () => {
    const u = await mobileUser();
    const first = await loginOk(u.email);
    const rotated = (await refresh(first.refreshToken)).body as IMobileBody;
    expect((await refresh(first.refreshToken)).status).toBe(401);
    expect((await refresh(rotated.refreshToken)).status).toBe(401);
  });

  it('expired, badly signed or unknown refresh → 401', async () => {
    const u = await mobileUser();
    const base = { sub: u.id, tenantId: u.tenantId, fam: randomUUID(), jti: randomUUID(), typ: 'refresh' };
    const expired = jwt.sign({ ...base, exp: Math.floor(Date.now() / 1000) - 10 }, SECRET, {
      audience: 'sofiapp-refresh',
    });
    const badSigned = jwt.sign(base, 'b'.repeat(32), { audience: 'sofiapp-refresh', expiresIn: 60 });
    const unknown = jwt.sign(base, SECRET, { audience: 'sofiapp-refresh', expiresIn: 60 });
    expect((await refresh(expired)).status).toBe(401);
    expect((await refresh(badSigned)).status).toBe(401);
    expect((await refresh(unknown)).status).toBe(401);
    expect((await refresh('not-a-jwt')).status).toBe(401);
  });

  it('inactive or deleted user → 401', async () => {
    const a = await mobileUser();
    const ta = await loginOk(a.email);
    await UserModel.updateOne({ _id: a.id }, { $set: { activo: false } });
    expect((await refresh(ta.refreshToken)).status).toBe(401);

    const b = await mobileUser();
    const tb = await loginOk(b.email);
    await UserModel.updateOne({ _id: b.id }, { $set: { eliminado: true } });
    expect((await refresh(tb.refreshToken)).status).toBe(401);
  });

  it('MOB-05 D6: inactive user or revoked session → 401 with SESSION_REVOKED', async () => {
    const a = await mobileUser();
    const ta = await loginOk(a.email);
    await UserModel.updateOne({ _id: a.id }, { $set: { activo: false } });
    const inactive = await refresh(ta.refreshToken);
    expect(inactive.status).toBe(401);
    expect(inactive.body.code).toBe('SESSION_REVOKED');

    // Never used but revoked (logout from elsewhere, ADR 0016 revocation).
    const b = await mobileUser();
    const tb = await loginOk(b.email);
    await RefreshToken.updateMany({ userId: new Types.ObjectId(b.id) }, { $set: { revokedAt: new Date() } });
    const revoked = await refresh(tb.refreshToken);
    expect(revoked.status).toBe(401);
    expect(revoked.body.code).toBe('SESSION_REVOKED');
  });

  it('MOB-05 D6: reused, unknown or expired refresh → 401 without a code', async () => {
    const u = await mobileUser();
    const first = await loginOk(u.email);
    await refresh(first.refreshToken);
    const reused = await refresh(first.refreshToken);
    expect(reused.status).toBe(401);
    expect(reused.body.code).toBeUndefined();

    const base = { sub: u.id, tenantId: u.tenantId, fam: randomUUID(), jti: randomUUID(), typ: 'refresh' };
    const unknown = jwt.sign(base, SECRET, { audience: 'sofiapp-refresh', expiresIn: 60 });
    expect((await refresh(unknown)).body.code).toBeUndefined();
    const expired = jwt.sign({ ...base, exp: Math.floor(Date.now() / 1000) - 10 }, SECRET, { audience: 'sofiapp-refresh' });
    expect((await refresh(expired)).body.code).toBeUndefined();
  });

  it('changing the own password revokes refresh tokens (CA-6)', async () => {
    const u = await mobileUser();
    const t = await loginOk(u.email);
    const change = await request(app)
      .patch('/api/auth/me/password')
      .set('Authorization', `Bearer ${t.accessToken}`)
      .send({ actual: PASSWORD, nueva: 'nueva-12345' });
    expect(change.status).toBe(204);
    expect((await refresh(t.refreshToken)).status).toBe(401);
  });
});

describe('POST /api/auth/mobile/logout (CA-6)', () => {
  it('204 and the family is revoked', async () => {
    const u = await mobileUser();
    const t = await loginOk(u.email);
    const res = await request(app).post('/api/auth/mobile/logout').send({ refreshToken: t.refreshToken });
    expect(res.status).toBe(204);
    expect((await refresh(t.refreshToken)).status).toBe(401);
  });

  it('204 also with an expired, revoked or garbage token', async () => {
    const u = await mobileUser();
    const t = await loginOk(u.email);
    await request(app).post('/api/auth/mobile/logout').send({ refreshToken: t.refreshToken });
    const again = await request(app).post('/api/auth/mobile/logout').send({ refreshToken: t.refreshToken });
    expect(again.status).toBe(204);
    const garbage = await request(app).post('/api/auth/mobile/logout').send({ refreshToken: 'x' });
    expect(garbage.status).toBe(204);
  });
});

describe('one login per device (CA-7)', () => {
  it('a new login on the same deviceId kills the previous family; another device does not', async () => {
    const u = await mobileUser();
    const device = randomUUID();
    const first = await loginOk(u.email, device);
    const other = await loginOk(u.email, randomUUID());
    await loginOk(u.email, device);
    expect((await refresh(first.refreshToken)).status).toBe(401);
    expect((await refresh(other.refreshToken)).status).toBe(200);
  });
});

describe('mobile login rate limit (CA-8)', () => {
  it('429 after the limit for the same ip + email; another email still passes', async () => {
    const u = await mobileUser();
    for (let i = 0; i < 10; i += 1) {
      expect((await mobileLogin(u.email, randomUUID(), 'wrong-pass')).status).toBe(401);
    }
    expect((await mobileLogin(u.email, randomUUID(), 'wrong-pass')).status).toBe(429);
    const other = await mobileUser();
    expect((await mobileLogin(other.email)).status).toBe(200);
  });
});

describe('storage (CA-9)', () => {
  it('stores only the SHA-256 hash, never the token', async () => {
    const u = await mobileUser();
    const { refreshToken } = await loginOk(u.email);
    const docs = await RefreshToken.find({}).lean();
    expect(docs).toHaveLength(1);
    expect(docs[0]!.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(docs)).not.toContain(refreshToken);
  });
});
