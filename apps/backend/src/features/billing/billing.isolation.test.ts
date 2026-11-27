import { describe, it, expect, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import app from '../../app.js';
import { Tenant } from '../tenant/tenant.model.js';
import { createScoped } from '../../repositories/base.repository.js';
import { crearTenant } from '../pendiente/pendiente.fixtures.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { Payment } from './payment.model.js';
import {
  crearPagoPendiente,
  obtenerPago,
  obtenerPagoPorReferencia,
  transicionarPago,
} from './payment.service.js';
import { resolverTenantPorReferencia } from './payment.resolver.js';
import { Subscription } from './subscription.model.js';
import { obtenerSuscripcion } from './subscription.service.js';
import {
  aceptacionesVigentes,
  cookie,
  crearPlanPagable,
  crearTenantConPrincipal,
  perfilValido,
} from './billing.test-helpers.js';
import { resetCacheTokensParaTests } from './billing-terminos.service.js';

/** CA-15 — aislamiento multi-tenant de la pasarela (HT-PAY-04). */
describe('HT-PAY-04 — aislamiento de billing', () => {
  let tenantA: Types.ObjectId;
  let tenantB: Types.ObjectId;
  let a: string;
  let b: string;

  beforeEach(async () => {
    await asegurarIndicesBilling();
    tenantA = await crearTenant('EmpresaA');
    tenantB = await crearTenant('EmpresaB');
    a = tenantA.toHexString();
    b = tenantB.toHexString();
  });

  it('el pago de A no se lee desde B (por id ni por referencia)', async () => {
    const pago = await crearPagoPendiente(a, dtoPago());
    await expect(obtenerPago(b, pago._id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(obtenerPagoPorReferencia(b, pago.reference)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('transicionar el pago de A con el tenant B → 404 y A sigue PENDIENTE', async () => {
    const pago = await crearPagoPendiente(a, dtoPago());
    await expect(
      transicionarPago(b, pago._id, 'APROBADO', { origen: 'webhook' }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect((await obtenerPago(a, pago._id)).estado).toBe('PENDIENTE');
  });

  it('un tenantId inyectado en los datos lo sobrescribe el del argumento', async () => {
    const dto = { ...dtoPago(), tenantId: b } as ReturnType<typeof dtoPago>;
    const pago = await crearPagoPendiente(a, dto);
    const doc = await Payment.collection.findOne({ reference: pago.reference });
    expect(String(doc?.tenantId)).toBe(a);
  });

  it('A y B tienen cada uno su PENDIENTE a la vez', async () => {
    await expect(crearPagoPendiente(a, dtoPago())).resolves.toMatchObject({ estado: 'PENDIENTE' });
    await expect(crearPagoPendiente(b, dtoPago())).resolves.toMatchObject({ estado: 'PENDIENTE' });
    expect(await Payment.countDocuments({})).toBe(2);
  });

  it('la suscripción de A no la ve B', async () => {
    await createScoped(Subscription, tenantA, { estado: 'activa', periodo: 'anual' });
    expect((await obtenerSuscripcion(a)).estado).toBe('activa');
    expect((await obtenerSuscripcion(b)).estado).toBe('sin_plan');
  });

  it('resolverTenantPorReferencia devuelve el tenant dueño, nunca el otro', async () => {
    const pagoA = await crearPagoPendiente(a, dtoPago());
    const pagoB = await crearPagoPendiente(b, dtoPago());
    expect((await resolverTenantPorReferencia(pagoA.reference))?.tenantId).toBe(a);
    expect((await resolverTenantPorReferencia(pagoB.reference))?.tenantId).toBe(b);
  });

  it('transicionar B no toca a A', async () => {
    const pagoA = await crearPagoPendiente(a, dtoPago());
    const pagoB = await crearPagoPendiente(b, dtoPago());
    await transicionarPago(b, pagoB._id, 'APROBADO', { origen: 'webhook' });
    expect((await obtenerPago(a, pagoA._id)).estado).toBe('PENDIENTE');
  });
});

/** CA 19 — aislamiento de los endpoints HTTP del tenant (HU-BILL-02). */
describe('HU-BILL-02 — aislamiento HTTP de /api/billing', () => {
  async function crearIntentoHttp(token: string, planId: string): Promise<string> {
    const res = await request(app)
      .post('/api/billing/intentos')
      .set(cookie(token))
      .send({ planId, periodo: 'mensual', aceptaciones: await aceptacionesVigentes() });
    expect(res.status).toBe(201);
    return res.body.reference as string;
  }

  beforeEach(async () => {
    await asegurarIndicesBilling();
    resetCacheTokensParaTests();
  });

  it('GET /intentos/<ref de B> con el token de A → 404; con el de B → 200', async () => {
    const A = await crearTenantConPrincipal();
    const B = await crearTenantConPrincipal();
    const planId = await crearPlanPagable('Iso1');
    for (const t of [A, B]) {
      await request(app).put('/api/billing/perfil-fiscal').set(cookie(t.token)).send(perfilValido());
    }
    const refB = await crearIntentoHttp(B.token, planId);
    const deA = await request(app).get(`/api/billing/intentos/${refB}`).set('Cookie', `token=${A.token}`);
    expect(deA.status).toBe(404);
    const deB = await request(app).get(`/api/billing/intentos/${refB}`).set('Cookie', `token=${B.token}`);
    expect(deB.status).toBe(200);
  });

  it('GET /pagos solo lista los pagos del tenant del token', async () => {
    const A = await crearTenantConPrincipal();
    const B = await crearTenantConPrincipal();
    const planId = await crearPlanPagable('Iso2');
    for (const t of [A, B]) {
      await request(app).put('/api/billing/perfil-fiscal').set(cookie(t.token)).send(perfilValido());
    }
    const refA = await crearIntentoHttp(A.token, planId);
    await crearIntentoHttp(B.token, planId);
    const res = await request(app).get('/api/billing/pagos').set('Cookie', `token=${A.token}`);
    expect(res.body.total).toBe(1);
    expect(res.body.data.map((p: { reference: string }) => p.reference)).toEqual([refA]);
  });

  it('PUT /perfil-fiscal solo modifica el tenant del token', async () => {
    const A = await crearTenantConPrincipal('activo', '111');
    const B = await crearTenantConPrincipal('activo', '222');
    const res = await request(app)
      .put('/api/billing/perfil-fiscal')
      .set(cookie(A.token))
      .send(perfilValido());
    expect(res.status).toBe(200);
    expect((await Tenant.findById(A.tenantId).lean())?.perfilFiscal?.razonSocial).toBe(
      'Empresa de Prueba SAS',
    );
    const b = await Tenant.findById(B.tenantId).lean();
    expect(b?.perfilFiscal).toBeUndefined();
    expect(b?.nit).toBe('222');
  });

  it('un tenantId en body, query o params no cambia a quién afecta', async () => {
    const A = await crearTenantConPrincipal();
    const B = await crearTenantConPrincipal();
    // body: el esquema estricto lo rechaza y B no recibe nada.
    const conBody = await request(app)
      .put('/api/billing/perfil-fiscal')
      .set(cookie(A.token))
      .send({ ...perfilValido(), tenantId: B.tenantId });
    expect(conBody.status).toBe(400);
    expect((await Tenant.findById(B.tenantId).lean())?.perfilFiscal).toBeUndefined();
    // query: se ignora; la lista sigue siendo la del token.
    const planId = await crearPlanPagable('Iso3');
    await request(app).put('/api/billing/perfil-fiscal').set(cookie(B.token)).send(perfilValido());
    await crearIntentoHttp(B.token, planId);
    const conQuery = await request(app)
      .get(`/api/billing/pagos?tenantId=${B.tenantId}`)
      .set('Cookie', `token=${A.token}`);
    expect(conQuery.status).toBe(200);
    expect(conQuery.body.total).toBe(0);
  });
});
