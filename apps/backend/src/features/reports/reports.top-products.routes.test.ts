import { describe, it, expect, beforeEach } from 'vitest';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const URL = '/api/reports/top-products';
const TENANT = '507f1f77bcf86cd799439013';

beforeEach(async () => {
  await enableTenantForTest(TENANT);
});

function token(rol: 'admin' | 'superadmin', subrol?: string): string {
  return jwt.sign(
    {
      sub: '507f1f77bcf86cd799439012',
      tenantId: rol === 'superadmin' ? null : TENANT,
      email: 'a@a.com',
      nombre: 'A',
      rol,
      ...(subrol ? { subrol } : {}),
      activo: true,
    },
    SECRET,
    { expiresIn: '1h' },
  );
}

const get = (t: string, qs = ''): request.Test => request(app).get(`${URL}${qs}`).set('Cookie', `token=${t}`);

describe('GET /api/reports/top-products — HU-REP-03', () => {
  it('sin JWT → 401', async () => {
    expect((await request(app).get(URL)).status).toBe(401);
  });

  it('superadmin (sin tenant) no accede: requireTenant lo corta como en toda ruta de tenant', async () => {
    expect((await get(token('superadmin'))).status).toBe(500);
  });

  it.each(['coordinator', 'secretary'])('admin con subrol %s → 200: los tres roles ven reportes (AUTH-05)', async (subrol) => {
    expect((await get(token('admin', subrol))).status).toBe(200);
  });

  it.each([undefined, 'director', 'manager'])('admin con subrol %s → 200 con la forma del contrato', async (subrol) => {
    const res = await get(token('admin', subrol));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual([
      'catalogoDisponible',
      'clasificadas',
      'generadoAt',
      'otros',
      'rango',
      'ranking',
      'restantes',
      'sinClasificar',
      'totalConsultas',
    ]);
  });

  it('sin query, el rango son los últimos 30 días y sin datos todo está en 0', async () => {
    const res = await get(token('admin'));
    const { desde, hasta } = res.body.rango as { desde: string; hasta: string };
    expect(Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000)).toBe(30);
    expect(res.body).toMatchObject({
      catalogoDisponible: false,
      totalConsultas: 0,
      ranking: [],
      restantes: { productos: 0, conversaciones: 0, share: 0 },
    });
  });

  it.each([
    ['hasta < desde', '?desde=2026-10-01&hasta=2026-09-01'],
    ['fecha inválida', '?desde=no-es-fecha'],
    ['rango > 366 días', '?desde=2025-01-01&hasta=2026-06-01'],
    ['top = 0', '?top=0'],
    ['top = 51', '?top=51'],
    ['top no entero', '?top=2.5'],
  ])('query inválida (%s) → 400', async (_caso, qs) => {
    expect((await get(token('admin'), qs)).status).toBe(400);
  });

  it('top en el borde (1 y 50) → 200', async () => {
    expect((await get(token('admin'), '?top=1')).status).toBe(200);
    expect((await get(token('admin'), '?top=50')).status).toBe(200);
  });
});
