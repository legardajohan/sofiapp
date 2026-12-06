import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const URL = '/api/admin/revenue';

const superadminToken = (): string =>
  jwt.sign(
    { sub: '507f1f77bcf86cd799439011', tenantId: null, email: 's@s.com', nombre: 'S', rol: 'superadmin', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );

const adminToken = (principal: boolean): string =>
  jwt.sign(
    {
      sub: '507f1f77bcf86cd799439012', tenantId: '507f1f77bcf86cd799439013', email: 'a@a.com',
      nombre: 'A', rol: 'admin', activo: true, esPrincipal: principal,
    },
    SECRET,
    { expiresIn: '1h' },
  );

describe('GET /api/admin/revenue — HU-SAAS-07', () => {
  it('without JWT -> 401', async () => {
    expect((await request(app).get(URL)).status).toBe(401);
  });

  it.each([true, false])('admin (principal=%s) -> 403', async (principal) => {
    const res = await request(app).get(URL).set('Cookie', `token=${adminToken(principal)}`);
    expect(res.status).toBe(403);
  });

  it('superadmin -> 200 with the contract shape', async () => {
    const res = await request(app).get(URL).set('Cookie', `token=${superadminToken()}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(
      ['expired', 'expiringSoon', 'generatedAt', 'manualActivations', 'month', 'monthCharges',
        'mrr', 'noPlan', 'pendingInvoices', 'subscriptions'].sort(),
    );
    expect(res.body.mrr.totalCop).toBe('0.00');
  });

  it('any query key -> 400', async () => {
    const res = await request(app).get(`${URL}?foo=1`).set('Cookie', `token=${superadminToken()}`);
    expect(res.status).toBe(400);
  });
});
