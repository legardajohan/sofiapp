import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { env } from '../../config/env.js';

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CSRF = 'test-csrf-token';

const superadmin = (): string =>
  jwt.sign(
    { sub: '507f1f77bcf86cd799439011', tenantId: null, email: 's@s.com', nombre: 'S', rol: 'superadmin', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
const admin = (): string =>
  jwt.sign(
    { sub: '507f1f77bcf86cd799439012', tenantId: '507f1f77bcf86cd799439013', email: 'a@a.com', nombre: 'A', rol: 'admin', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
const mut = (t: string) => ({ Cookie: [`token=${t}`, `csrfToken=${CSRF}`], 'X-CSRF-Token': CSRF });

describe('/api/admin/billing — HU-BILL-01', () => {
  it('sin token → 401', async () => {
    expect((await request(app).get('/api/admin/billing/integracion')).status).toBe(401);
    const post = await request(app)
      .post('/api/admin/billing/integracion/prueba')
      .set({ Cookie: `csrfToken=${CSRF}`, 'X-CSRF-Token': CSRF });
    expect(post.status).toBe(401);
  });

  it('admin con tenantId → 403 en ambas rutas', async () => {
    const g = await request(app).get('/api/admin/billing/integracion').set('Cookie', `token=${admin()}`);
    const p = await request(app).post('/api/admin/billing/integracion/prueba').set(mut(admin())).send({});
    expect(g.status).toBe(403);
    expect(p.status).toBe(403);
  });

  it('superadmin → estado con las 4 llaves y la sonda con el stub', async () => {
    const g = await request(app).get('/api/admin/billing/integracion').set('Cookie', `token=${superadmin()}`);
    expect(g.status).toBe(200);
    expect(g.body.llaves).toHaveLength(4);
    expect(g.body.proveedor).toBe('stub');

    const p = await request(app).post('/api/admin/billing/integracion/prueba').set(mut(superadmin())).send({});
    expect(p.status).toBe(200);
    expect(p.body.ok).toBe(true);
  });

  it('con llaves conocidas en el entorno, el JSON no contiene ninguna completa', async () => {
    const llaves = {
      WOMPI_PUBLIC_KEY: 'pub_test_PUBLICACOMPLETA1234',
      WOMPI_PRIVATE_KEY: 'prv_test_PRIVADACOMPLETA5678',
      WOMPI_EVENTS_SECRET: 'test_events_SECRETOEVENTOS9999',
      WOMPI_INTEGRITY_SECRET: 'test_integrity_SECRETOINTEGRIDAD0000',
    } as const;
    const e = env as unknown as Record<string, string | undefined>;
    const original = { ...e };
    Object.assign(e, llaves);
    try {
      const res = await request(app).get('/api/admin/billing/integracion').set('Cookie', `token=${superadmin()}`);
      expect(res.status).toBe(200);
      const texto = JSON.stringify(res.body);
      for (const v of Object.values(llaves)) expect(texto).not.toContain(v);
      expect(texto).not.toContain('PRIVADACOMPLETA');
      expect(texto).not.toContain('SECRETOEVENTOS');
      expect(texto).not.toContain('SECRETOINTEGRIDAD');
      expect(res.body.llaves.every((l: { formatoValido: boolean }) => l.formatoValido)).toBe(true);
    } finally {
      for (const k of Object.keys(llaves)) e[k] = original[k];
    }
  });

  it('una entrada inesperada se rechaza con 400', async () => {
    const res = await request(app).post('/api/admin/billing/integracion/prueba').set(mut(superadmin())).send({ x: 1 });
    expect(res.status).toBe(400);
  });
});
