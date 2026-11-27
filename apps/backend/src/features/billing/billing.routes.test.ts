import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { crearUsuario } from '../users/user.test-helpers.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import {
  SECRET,
  aceptacionesVigentes,
  cookie,
  crearPlanPagable,
  crearTenantConPrincipal,
  perfilValido,
  tokenDe,
} from './billing.test-helpers.js';
import { resetCacheTokensParaTests } from './billing-terminos.service.js';
import { resetThrottleParaTests } from './billing-consulta.throttle.js';

const get = (url: string, token: string) => request(app).get(url).set('Cookie', `token=${token}`);

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetCacheTokensParaTests();
  resetThrottleParaTests();
});

const RUTAS_GET = [
  '/api/billing/planes',
  '/api/billing/suscripcion',
  '/api/billing/perfil-fiscal',
  '/api/billing/terminos',
  '/api/billing/pagos',
  '/api/billing/intentos/SOFI-AAAAAAAAAAAAAAAAAAAAAAAA',
];

describe('/api/billing — acceso (CA 3)', () => {
  it('sin token → 401', async () => {
    for (const url of RUTAS_GET) expect((await request(app).get(url)).status).toBe(401);
  });

  it('un admin que no es principal → 403 en toda la superficie', async () => {
    const { tenantId } = await crearTenantConPrincipal();
    const otro = await crearUsuario(tenantId, { esPrincipal: false });
    const token = tokenDe(otro.id, tenantId);
    for (const url of RUTAS_GET) expect((await get(url, token)).status).toBe(403);
    expect((await request(app).put('/api/billing/perfil-fiscal').set(cookie(token)).send(perfilValido())).status).toBe(403);
    expect((await request(app).post('/api/billing/intentos').set(cookie(token)).send({})).status).toBe(403);
  });

  it('un superadmin → 403', async () => {
    const token = jwt.sign(
      { sub: '507f1f77bcf86cd799439011', tenantId: null, email: 's@s.com', nombre: 'S', rol: 'superadmin', activo: true },
      SECRET,
      { expiresIn: '1h' },
    );
    for (const url of RUTAS_GET) expect((await get(url, token)).status).toBe(403);
  });

  it.each(['suspendido', 'prueba'] as const)(
    'el principal de un tenant %s SÍ puede crear un intento (sin requireActiveTenant)',
    async (estado) => {
      const { token } = await crearTenantConPrincipal(estado);
      await request(app).put('/api/billing/perfil-fiscal').set(cookie(token)).send(perfilValido());
      const planId = await crearPlanPagable();
      const res = await request(app)
        .post('/api/billing/intentos')
        .set(cookie(token))
        .send({ planId, periodo: 'mensual', aceptaciones: await aceptacionesVigentes() });
      expect(res.status).toBe(201);
    },
  );
});

describe('GET /planes — catálogo sin costeo (CA 4)', () => {
  it('lista solo planes pagables con desglose como strings y sin datos de costeo', async () => {
    const { token } = await crearTenantConPrincipal();
    await crearPlanPagable('Pagable', { mensual: '119000', trimestral: '321300' });
    await crearPlanPagable('Sin precios', {});
    const res = await get('/api/billing/planes', token);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    const plan = res.body[0];
    expect(plan.nombre).toBe('Pagable');
    expect(Object.keys(plan.precios).sort()).toEqual(['mensual', 'trimestral']);
    expect(plan.precios.mensual).toEqual({
      totalCop: '119000.00',
      baseCop: '100000.00',
      ivaCop: '19000.00',
      equivalenteMensualCop: '119000.00',
    });
    expect(plan.precios.trimestral.equivalenteMensualCop).toBe('107100.00');
    const claves = Object.keys(plan);
    for (const prohibida of ['costoEstimado', 'fotografiaFinanciera', 'precio', 'margen', 'perfilesPermitidos']) {
      expect(claves).not.toContain(prohibida);
    }
    expect(JSON.stringify(res.body)).not.toContain('costoEstimado');
    expect(JSON.stringify(res.body)).not.toContain('fotografiaFinanciera');
  });
});

describe('GET /terminos (CA 5)', () => {
  it('devuelve los tokens de Wompi y los 3 documentos con los defaults de la landing', async () => {
    const { token } = await crearTenantConPrincipal();
    const res = await get('/api/billing/terminos', token);
    expect(res.status).toBe(200);
    expect(res.body.wompi.aceptacion.token).toBeTruthy();
    expect(res.body.wompi.datosPersonales.token).toBeTruthy();
    expect(res.body.sofiapp.map((d: { tipo: string }) => d.tipo)).toEqual([
      'terminos',
      'privacidad',
      'tratamiento',
    ]);
    for (const d of res.body.sofiapp) {
      expect(d.url).toBe('https://landing-page-sofiapp-final.vercel.app/#terminos');
      expect(d.version).toBe('2026-11');
    }
  });
});

describe('perfil fiscal por HTTP (CA 1, 2)', () => {
  it('GET precarga desde tenant.nit; PUT valida el DV y guarda', async () => {
    const { token } = await crearTenantConPrincipal('activo', '900123456');
    const pre = await get('/api/billing/perfil-fiscal', token);
    expect(pre.status).toBe(200);
    expect(pre.body.completo).toBe(false);
    expect(pre.body.perfil).toMatchObject({ tipoDocumento: 'NIT', numeroDocumento: '900123456' });

    const malo = await request(app)
      .put('/api/billing/perfil-fiscal')
      .set(cookie(token))
      .send(perfilValido({ dv: '0' }));
    expect(malo.status).toBe(400);

    const ok = await request(app).put('/api/billing/perfil-fiscal').set(cookie(token)).send(perfilValido());
    expect(ok.status).toBe(200);
    expect(ok.body.completo).toBe(true);
  });
});

describe('POST /intentos — el monto nunca viene del cliente (CA 6, 10)', () => {
  it.each([
    ['amountInCents', 1],
    ['amount', 1],
    ['precio', 1],
    ['tenantId', '507f1f77bcf86cd799439011'],
    ['cualquierOtra', 'x'],
  ])('la clave extra %s → 400', async (clave, valor) => {
    const { token } = await crearTenantConPrincipal();
    const planId = await crearPlanPagable();
    const res = await request(app)
      .post('/api/billing/intentos')
      .set(cookie(token))
      .send({ planId, periodo: 'mensual', aceptaciones: await aceptacionesVigentes(), [clave]: valor });
    expect(res.status).toBe(400);
  });

  it('una clave extra dentro de aceptaciones → 400', async () => {
    const { token } = await crearTenantConPrincipal();
    const planId = await crearPlanPagable();
    const aceptaciones = { ...(await aceptacionesVigentes()), amountInCents: 1 };
    const res = await request(app)
      .post('/api/billing/intentos')
      .set(cookie(token))
      .send({ planId, periodo: 'mensual', aceptaciones });
    expect(res.status).toBe(400);
  });

  it('un intento válido responde 201 con los datos firmados del Widget', async () => {
    const { token } = await crearTenantConPrincipal();
    await request(app).put('/api/billing/perfil-fiscal').set(cookie(token)).send(perfilValido());
    const planId = await crearPlanPagable('Widget', { mensual: '119000' });
    const res = await request(app)
      .post('/api/billing/intentos')
      .set(cookie(token))
      .send({ planId, periodo: 'mensual', aceptaciones: await aceptacionesVigentes() });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ currency: 'COP', amountInCents: 11_900_000 });
    expect(res.body.signatureIntegrity).toMatch(/^[0-9a-f]{64}$/);
    expect(new URL(res.body.redirectUrl).searchParams.get('ref')).toBe(res.body.reference);
  });

  it('superado el límite de intentos → 429', async () => {
    const { token } = await crearTenantConPrincipal();
    let ultimo = 0;
    for (let i = 0; i < 11; i += 1) {
      ultimo = (await request(app).post('/api/billing/intentos').set(cookie(token)).send({})).status;
    }
    expect(ultimo).toBe(429);
  });
});

describe('GET /pagos y /suscripcion (CA 12, 13)', () => {
  it('suscripción sin documento → sin_plan', async () => {
    const { token } = await crearTenantConPrincipal();
    const res = await get('/api/billing/suscripcion', token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ estado: 'sin_plan', planId: null, planNombre: null });
  });

  it('el historial viene paginado, ordenado y valida el límite', async () => {
    const { token } = await crearTenantConPrincipal();
    await request(app).put('/api/billing/perfil-fiscal').set(cookie(token)).send(perfilValido());
    const planId = await crearPlanPagable('Hist');
    for (const periodo of ['mensual', 'trimestral']) {
      await request(app)
        .post('/api/billing/intentos')
        .set(cookie(token))
        .send({ planId, periodo, aceptaciones: await aceptacionesVigentes() });
    }
    const res = await get('/api/billing/pagos?page=1&limit=1', token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 1, total: 2 });
    expect(res.body.data[0].periodo).toBe('trimestral');
    expect((await get('/api/billing/pagos?limit=1000', token)).status).toBe(400);
  });

  it('GET /intentos/:reference con referencia mal formada → 400', async () => {
    const { token } = await crearTenantConPrincipal();
    expect((await get('/api/billing/intentos/no-es-referencia', token)).status).toBe(400);
    expect((await get(`/api/billing/intentos/SOFI-${'A'.repeat(24)}`, token)).status).toBe(404);
  });

  it('el CSRF sigue exigiéndose en las escrituras', async () => {
    const { token } = await crearTenantConPrincipal();
    const sinCsrf = await request(app)
      .put('/api/billing/perfil-fiscal')
      .set('Cookie', `token=${token}`)
      .send(perfilValido());
    expect(sinCsrf.status).toBe(403);
  });
});
