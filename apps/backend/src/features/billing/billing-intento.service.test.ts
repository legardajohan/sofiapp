import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env.js';
import { aCentavos } from '../../services/pricing/money.util.js';
import { Plan } from '../plan/plan.model.js';
import { Payment } from './payment.model.js';
import {
  aceptacionesVigentes,
  crearPlanPagable,
  crearTenantConPrincipal,
  perfilValido,
  stub,
  transaccion,
} from './billing.test-helpers.js';
import { consultarIntento, crearIntento, listarPagos } from './billing-intento.service.js';
import { resetThrottleParaTests } from './billing-consulta.throttle.js';
import { guardarPerfilFiscal } from './billing-perfil.service.js';
import { resetCacheTokensParaTests } from './billing-terminos.service.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import type { CrearIntentoDTO } from './billing.types.js';

const ACTOR = { userId: '507f1f77bcf86cd799439012', ip: '203.0.113.9' };

async function dto(planId: string, periodo: CrearIntentoDTO['periodo'] = 'mensual'): Promise<CrearIntentoDTO> {
  return { planId, periodo, aceptaciones: await aceptacionesVigentes() };
}

async function tenantListo(): Promise<string> {
  const { tenantId } = await crearTenantConPrincipal();
  await guardarPerfilFiscal(tenantId, perfilValido());
  return tenantId;
}

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetThrottleParaTests();
  resetCacheTokensParaTests();
  vi.restoreAllMocks();
});

describe('crearIntento — HU-BILL-02', () => {
  it('el monto sale del plan: amountInCents = aCentavos(precios[periodo])', async () => {
    const tenantId = await tenantListo();
    const planId = await crearPlanPagable('P1', { mensual: '119000', trimestral: '321300.50' });
    const r = await crearIntento(tenantId, ACTOR, await dto(planId, 'trimestral'));
    expect(r.amountInCents).toBe(aCentavos('321300.50'));
    expect(r.currency).toBe('COP');
    const pago = await Payment.findOne({ reference: r.reference }).lean();
    expect(pago?.amountInCents).toBe(aCentavos('321300.50'));
  });

  it('guarda snapshot fiscal, aceptaciones con IP y fecha, intentadoPor y expiraEn; redirectUrl con ?ref=', async () => {
    const tenantId = await tenantListo();
    const planId = await crearPlanPagable('P2');
    const antes = Date.now();
    const r = await crearIntento(tenantId, ACTOR, await dto(planId));
    const pago = await Payment.findOne({ reference: r.reference }).lean();
    expect(pago?.estado).toBe('PENDIENTE');
    expect(pago?.datosFiscales).toMatchObject({
      tipoDocumento: 'NIT',
      numeroDocumento: '900123456',
      razonSocial: 'Empresa de Prueba SAS',
    });
    expect(pago?.aceptaciones.ip).toBe(ACTOR.ip);
    expect(pago?.aceptaciones.aceptadoEn).toBeInstanceOf(Date);
    expect(String(pago?.intentadoPor)).toBe(ACTOR.userId);
    const esperado = antes + env.BILLING_CHECKOUT_TTL_MIN * 60_000;
    expect(Math.abs((pago?.expiraEn.getTime() ?? 0) - esperado)).toBeLessThan(10_000);
    expect(new URL(r.redirectUrl).searchParams.get('ref')).toBe(r.reference);
  });

  describe('precondiciones → 409 (cada una con su mensaje)', () => {
    it('plan inexistente o inactivo', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P3');
      await Plan.updateOne({ _id: planId }, { $set: { activo: false } });
      await expect(crearIntento(tenantId, ACTOR, await dto(planId))).rejects.toMatchObject({
        statusCode: 409,
        message: 'El plan no está disponible',
      });
    });

    it('periodo sin precio', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P4', { mensual: '119000' });
      await expect(crearIntento(tenantId, ACTOR, await dto(planId, 'anual'))).rejects.toMatchObject({
        statusCode: 409,
        message: 'El plan no está disponible en ese periodo',
      });
    });

    it('perfil fiscal incompleto', async () => {
      const { tenantId } = await crearTenantConPrincipal();
      const planId = await crearPlanPagable('P5');
      await expect(crearIntento(tenantId, ACTOR, await dto(planId))).rejects.toMatchObject({
        statusCode: 409,
        message: 'Completa tus datos de facturación',
      });
    });

    it('versión de términos o de política distinta de la vigente', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P6');
      const base = await dto(planId);
      for (const campo of ['versionTerminosSofi', 'versionPoliticaDatos'] as const) {
        const malo = { ...base, aceptaciones: { ...base.aceptaciones, [campo]: '1999-01' } };
        await expect(crearIntento(tenantId, ACTOR, malo)).rejects.toMatchObject({
          statusCode: 409,
          message: 'Los términos cambiaron; acéptalos de nuevo',
        });
      }
    });

    it('token de Wompi distinto del actual', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P7');
      const base = await dto(planId);
      for (const campo of ['tokenAceptacionWompi', 'tokenDatosPersonalesWompi'] as const) {
        const malo = { ...base, aceptaciones: { ...base.aceptaciones, [campo]: 'token_viejo' } };
        await expect(crearIntento(tenantId, ACTOR, malo)).rejects.toMatchObject({ statusCode: 409 });
      }
      expect(await Payment.countDocuments({})).toBe(0);
    });
  });

  describe('pendiente previo (decisión 7)', () => {
    it('mismo plan, periodo y monto con tiempo de sobra → se reutiliza (misma referencia)', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P8');
      const a = await crearIntento(tenantId, ACTOR, await dto(planId));
      const b = await crearIntento(tenantId, ACTOR, await dto(planId));
      expect(b.reference).toBe(a.reference);
      expect(await Payment.countDocuments({ tenantId })).toBe(1);
    });

    it('distinto periodo y sin transacción en Wompi → el previo pasa a EXPIRADO y se crea uno nuevo', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P9');
      const a = await crearIntento(tenantId, ACTOR, await dto(planId, 'mensual'));
      const b = await crearIntento(tenantId, ACTOR, await dto(planId, 'trimestral'));
      expect(b.reference).not.toBe(a.reference);
      const previo = await Payment.findOne({ reference: a.reference }).lean();
      expect(previo?.estado).toBe('EXPIRADO');
      expect(previo?.origenTransicion).toBe('consulta');
      expect((await Payment.findOne({ reference: b.reference }).lean())?.estado).toBe('PENDIENTE');
    });

    it('con una transacción PENDING en Wompi (PSE en curso) → 409 y el previo no cambia', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P10');
      const a = await crearIntento(tenantId, ACTOR, await dto(planId, 'mensual'));
      stub().sembrarTransaccion(transaccion(a.reference, a.amountInCents, 'PENDIENTE', 'PENDING'));
      await expect(crearIntento(tenantId, ACTOR, await dto(planId, 'trimestral'))).rejects.toMatchObject({
        statusCode: 409,
        message: 'Tienes un pago en proceso',
      });
      expect((await Payment.findOne({ reference: a.reference }).lean())?.estado).toBe('PENDIENTE');
    });

    it('con una transacción terminal → se aplica al previo y luego se crea el nuevo', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P11');
      const a = await crearIntento(tenantId, ACTOR, await dto(planId, 'mensual'));
      stub().sembrarTransaccion(transaccion(a.reference, a.amountInCents, 'APROBADO', 'APPROVED'));
      const b = await crearIntento(tenantId, ACTOR, await dto(planId, 'trimestral'));
      expect((await Payment.findOne({ reference: a.reference }).lean())?.estado).toBe('APROBADO');
      expect((await Payment.findOne({ reference: b.reference }).lean())?.estado).toBe('PENDIENTE');
    });

    it('si cambió el perfil fiscal no se reutiliza el snapshot viejo', async () => {
      const tenantId = await tenantListo();
      const planId = await crearPlanPagable('P12');
      const a = await crearIntento(tenantId, ACTOR, await dto(planId));
      await guardarPerfilFiscal(tenantId, perfilValido({ razonSocial: 'Otra Razón SAS' }));
      const b = await crearIntento(tenantId, ACTOR, await dto(planId));
      expect(b.reference).not.toBe(a.reference);
      const nuevo = await Payment.findOne({ reference: b.reference }).lean();
      expect(nuevo?.datosFiscales?.razonSocial).toBe('Otra Razón SAS');
    });
  });
});

describe('consultarIntento — HU-BILL-02', () => {
  async function pendiente(): Promise<{ tenantId: string; reference: string; centavos: number }> {
    const tenantId = await tenantListo();
    const planId = await crearPlanPagable(`PC-${Math.random()}`);
    const r = await crearIntento(tenantId, ACTOR, await dto(planId));
    return { tenantId, reference: r.reference, centavos: r.amountInCents };
  }

  it('pendiente + transacción APPROVED en el stub → APROBADO', async () => {
    const { tenantId, reference, centavos } = await pendiente();
    stub().sembrarTransaccion(transaccion(reference, centavos, 'APROBADO', 'APPROVED'));
    const r = await consultarIntento(tenantId, reference);
    expect(r.estado).toBe('APROBADO');
    expect(r.finalizadoEn).not.toBeNull();
    expect(r).toHaveProperty('plan.nombre');
    expect(r).toHaveProperty('totalCop');
  });

  it('dos llamadas dentro de 5 s → una sola consulta a la pasarela', async () => {
    const { tenantId, reference } = await pendiente();
    const espia = vi.spyOn(stub(), 'buscarPorReferencia');
    await consultarIntento(tenantId, reference);
    await consultarIntento(tenantId, reference);
    expect(espia).toHaveBeenCalledTimes(1);
  });

  it('la pasarela caída no rompe: devuelve el estado guardado', async () => {
    const { tenantId, reference } = await pendiente();
    vi.spyOn(stub(), 'buscarPorReferencia').mockRejectedValue(new Error('Wompi caído'));
    const r = await consultarIntento(tenantId, reference);
    expect(r.estado).toBe('PENDIENTE');
  });

  it('un pago que ya es terminal no consulta a la pasarela', async () => {
    const { tenantId, reference, centavos } = await pendiente();
    stub().sembrarTransaccion(transaccion(reference, centavos, 'RECHAZADO', 'DECLINED'));
    await consultarIntento(tenantId, reference);
    resetThrottleParaTests();
    const espia = vi.spyOn(stub(), 'buscarPorReferencia');
    const r = await consultarIntento(tenantId, reference);
    expect(r.estado).toBe('RECHAZADO');
    expect(espia).not.toHaveBeenCalled();
  });

  it('referencia desconocida → 404', async () => {
    const { tenantId } = await pendiente();
    await expect(consultarIntento(tenantId, 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('listarPagos — HU-BILL-02', () => {
  it('pagina y ordena por createdAt descendente', async () => {
    const tenantId = await tenantListo();
    const planId = await crearPlanPagable('PH');
    for (const periodo of ['mensual', 'trimestral'] as const) {
      await crearIntento(tenantId, ACTOR, await dto(planId, periodo));
    }
    const p1 = await listarPagos(tenantId, 1, 1);
    expect(p1.total).toBe(2);
    expect(p1.data).toHaveLength(1);
    expect(p1.data[0]?.periodo).toBe('trimestral');
    expect(p1.data[0]?.plan.nombre).toBe('PH');
    const p2 = await listarPagos(tenantId, 2, 1);
    expect(p2.data[0]?.periodo).toBe('mensual');
  });
});
