import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env.js';
import { aCentavos } from '../../services/pricing/money.util.js';
import { Plan } from '../plan/plan.model.js';
import { Subscription } from './subscription.model.js';
import { Types } from 'mongoose';
import { Payment } from './payment.model.js';
import {
  createPayablePlan,
  createTenantWithPrincipal,
  currentAcceptances,
  stub,
  transaction,
  validProfile,
} from './billing.test-helpers.js';
import { createAttempt, getAttemptStatus, listPayments } from './billing-attempt.service.js';
import { resetThrottleForTests } from './billing-status-poll.throttle.js';
import { saveFiscalProfile } from './billing-fiscal-profile.service.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import type { CreateAttemptDTO } from './billing.types.js';

const ACTOR = { userId: '507f1f77bcf86cd799439012', ip: '203.0.113.9' };

async function dto(planId: string, period: CreateAttemptDTO['period'] = 'mensual'): Promise<CreateAttemptDTO> {
  return { planId, period, acceptances: await currentAcceptances() };
}

async function readyTenant(): Promise<string> {
  const { tenantId } = await createTenantWithPrincipal();
  await saveFiscalProfile(tenantId, validProfile());
  return tenantId;
}

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetThrottleForTests();
  vi.restoreAllMocks();
});

describe('createAttempt — HU-BILL-02', () => {
  it('the amount comes from the plan: amountInCents = aCentavos(precios[period])', async () => {
    const tenantId = await readyTenant();
    const planId = await createPayablePlan('P1', { mensual: '119000', trimestral: '321300.50' });
    const r = await createAttempt(tenantId, ACTOR, await dto(planId, 'trimestral'));
    expect(r.amountInCents).toBe(aCentavos('321300.50'));
    expect(r.currency).toBe('COP');
    const payment = await Payment.findOne({ reference: r.reference }).lean();
    expect(payment?.amountInCents).toBe(aCentavos('321300.50'));
  });

  it('stores the fiscal snapshot, acceptances with IP and date, intentadoPor and expiraEn; redirectUrl carries ?ref=', async () => {
    const tenantId = await readyTenant();
    const planId = await createPayablePlan('P2');
    const before = Date.now();
    const r = await createAttempt(tenantId, ACTOR, await dto(planId));
    const payment = await Payment.findOne({ reference: r.reference }).lean();
    expect(payment?.estado).toBe('PENDIENTE');
    expect(payment?.fiscalData).toMatchObject({
      documentType: 'NIT',
      documentNumber: '900123456',
      legalName: 'Empresa de Prueba SAS',
    });
    expect(payment?.aceptaciones?.ip).toBe(ACTOR.ip);
    expect(payment?.aceptaciones?.aceptadoEn).toBeInstanceOf(Date);
    expect(String(payment?.intentadoPor)).toBe(ACTOR.userId);
    const expected = before + env.BILLING_CHECKOUT_TTL_MIN * 60_000;
    expect(Math.abs((payment?.expiraEn.getTime() ?? 0) - expected)).toBeLessThan(10_000);
    expect(new URL(r.redirectUrl).searchParams.get('ref')).toBe(r.reference);
  });

  describe('preconditions → 409 (each with its own message)', () => {
    it('plan missing or inactive', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P3');
      await Plan.updateOne({ _id: planId }, { $set: { activo: false } });
      await expect(createAttempt(tenantId, ACTOR, await dto(planId))).rejects.toMatchObject({
        statusCode: 409,
        message: 'El plan no está disponible',
      });
    });

    it('period without a price', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P4', { mensual: '119000' });
      await expect(createAttempt(tenantId, ACTOR, await dto(planId, 'anual'))).rejects.toMatchObject({
        statusCode: 409,
        message: 'El plan no está disponible en ese periodo',
      });
    });

    it('incomplete fiscal profile', async () => {
      const { tenantId } = await createTenantWithPrincipal();
      const planId = await createPayablePlan('P5');
      await expect(createAttempt(tenantId, ACTOR, await dto(planId))).rejects.toMatchObject({
        statusCode: 409,
        message: 'Completa tus datos de facturación',
      });
    });

    it('terms or policy version different from the current one', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P6');
      const base = await dto(planId);
      for (const field of ['sofiTermsVersion', 'dataPolicyVersion'] as const) {
        const bad = { ...base, acceptances: { ...base.acceptances, [field]: '1999-01' } };
        await expect(createAttempt(tenantId, ACTOR, bad)).rejects.toMatchObject({
          statusCode: 409,
          message: 'Los términos cambiaron; acéptalos de nuevo',
        });
      }
    });

  });

  it('stores only the two SofiApp versions (no Wompi tokens) and never asks the provider for tokens', async () => {
    const tenantId = await readyTenant();
    const planId = await createPayablePlan('P7');
    const spy = vi.spyOn(stub(), 'obtenerTokensAceptacion');
    const r = await createAttempt(tenantId, ACTOR, await dto(planId));
    const payment = await Payment.findOne({ reference: r.reference }).lean();
    expect(payment?.aceptaciones).toMatchObject({
      versionTerminosSofi: env.LEGAL_TERMS_VERSION,
      versionPoliticaDatos: env.LEGAL_POLICY_VERSION,
      ip: ACTOR.ip,
    });
    expect(payment?.aceptaciones).not.toHaveProperty('tokenAceptacionWompi');
    expect(payment?.aceptaciones).not.toHaveProperty('tokenDatosPersonalesWompi');
    expect(spy).not.toHaveBeenCalled();
  });

  describe('upgrade-only rule (ADR 0024 §5)', () => {
    const DAY = 86_400_000;

    async function tenantWithPlan(
      tier: number | undefined,
      state: { estado: 'activa' | 'vencida'; msLeft: number } = { estado: 'activa', msLeft: 10 * DAY },
    ): Promise<{ tenantId: string; currentPlanId: string }> {
      const tenantId = await readyTenant();
      const currentPlanId = await createPayablePlan(
        `Cur-${new Types.ObjectId().toHexString()}`,
        { mensual: '119000' },
        tier === undefined ? {} : { tier },
      );
      await Subscription.create({
        tenantId,
        estado: state.estado,
        planId: currentPlanId,
        planVersion: 1,
        periodo: 'mensual',
        origen: 'pago',
        vigenciaDesde: new Date(Date.now() - DAY),
        vigenciaHasta: new Date(Date.now() + state.msLeft),
      });
      return { tenantId, currentPlanId };
    }

    const planOfTier = (tier?: number): Promise<string> =>
      createPayablePlan(`T-${new Types.ObjectId().toHexString()}`, { mensual: '119000' }, tier === undefined ? {} : { tier });

    it('lower tier with a current subscription → 409 and no payment', async () => {
      const { tenantId } = await tenantWithPlan(2);
      const lower = await planOfTier(1);
      await expect(createAttempt(tenantId, ACTOR, await dto(lower))).rejects.toMatchObject({
        statusCode: 409,
        message: 'Para bajar de plan, contáctanos',
      });
      expect(await Payment.countDocuments({ tenantId })).toBe(0);
    });

    it('same plan, same tier and higher tier → allowed', async () => {
      const { tenantId, currentPlanId } = await tenantWithPlan(2);
      const sameTier = await planOfTier(2);
      const higher = await planOfTier(3);
      await expect(createAttempt(tenantId, ACTOR, await dto(currentPlanId))).resolves.toBeDefined();
      await expect(createAttempt(tenantId, ACTOR, await dto(sameTier))).resolves.toBeDefined();
      await expect(createAttempt(tenantId, ACTOR, await dto(higher))).resolves.toBeDefined();
    });

    it('no restriction without a subscription, when expired, or when a tier is missing', async () => {
      const lower = await planOfTier(1);
      const noTier = await planOfTier();

      const none = await readyTenant();
      await expect(createAttempt(none, ACTOR, await dto(lower))).resolves.toBeDefined();

      const overdue = await tenantWithPlan(2, { estado: 'vencida', msLeft: -DAY });
      await expect(createAttempt(overdue.tenantId, ACTOR, await dto(lower))).resolves.toBeDefined();

      const stale = await tenantWithPlan(2, { estado: 'activa', msLeft: -1000 });
      await expect(createAttempt(stale.tenantId, ACTOR, await dto(lower))).resolves.toBeDefined();

      const legacy = await tenantWithPlan(undefined);
      await expect(createAttempt(legacy.tenantId, ACTOR, await dto(lower))).resolves.toBeDefined();

      const withTier = await tenantWithPlan(2);
      await expect(createAttempt(withTier.tenantId, ACTOR, await dto(noTier))).resolves.toBeDefined();
    });
  });

  describe('previous pending attempt (decision 7)', () => {
    it('same plan, period and amount with time left → reused (same reference)', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P8');
      const a = await createAttempt(tenantId, ACTOR, await dto(planId));
      const b = await createAttempt(tenantId, ACTOR, await dto(planId));
      expect(b.reference).toBe(a.reference);
      expect(await Payment.countDocuments({ tenantId })).toBe(1);
    });

    it('different period and no transaction on Wompi → the previous one becomes EXPIRADO and a new one is created', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P9');
      const a = await createAttempt(tenantId, ACTOR, await dto(planId, 'mensual'));
      const b = await createAttempt(tenantId, ACTOR, await dto(planId, 'trimestral'));
      expect(b.reference).not.toBe(a.reference);
      const previous = await Payment.findOne({ reference: a.reference }).lean();
      expect(previous?.estado).toBe('EXPIRADO');
      expect(previous?.origenTransicion).toBe('consulta');
      expect((await Payment.findOne({ reference: b.reference }).lean())?.estado).toBe('PENDIENTE');
    });

    it('with a PENDING transaction on Wompi (PSE in progress) → 409 and the previous one is unchanged', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P10');
      const a = await createAttempt(tenantId, ACTOR, await dto(planId, 'mensual'));
      stub().sembrarTransaccion(transaction(a.reference, a.amountInCents, 'PENDIENTE', 'PENDING'));
      await expect(createAttempt(tenantId, ACTOR, await dto(planId, 'trimestral'))).rejects.toMatchObject({
        statusCode: 409,
        message: 'Tienes un pago en proceso',
      });
      expect((await Payment.findOne({ reference: a.reference }).lean())?.estado).toBe('PENDIENTE');
    });

    it('with a terminal transaction → it is applied to the previous one and then the new one is created', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P11');
      const a = await createAttempt(tenantId, ACTOR, await dto(planId, 'mensual'));
      stub().sembrarTransaccion(transaction(a.reference, a.amountInCents, 'APROBADO', 'APPROVED'));
      const b = await createAttempt(tenantId, ACTOR, await dto(planId, 'trimestral'));
      expect((await Payment.findOne({ reference: a.reference }).lean())?.estado).toBe('APROBADO');
      expect((await Payment.findOne({ reference: b.reference }).lean())?.estado).toBe('PENDIENTE');
    });

    it('if the fiscal profile changed, the old snapshot is not reused', async () => {
      const tenantId = await readyTenant();
      const planId = await createPayablePlan('P12');
      const a = await createAttempt(tenantId, ACTOR, await dto(planId));
      await saveFiscalProfile(tenantId, validProfile({ legalName: 'Otra Razón SAS' }));
      const b = await createAttempt(tenantId, ACTOR, await dto(planId));
      expect(b.reference).not.toBe(a.reference);
      const fresh = await Payment.findOne({ reference: b.reference }).lean();
      expect(fresh?.fiscalData?.legalName).toBe('Otra Razón SAS');
    });
  });
});

describe('getAttemptStatus — HU-BILL-02', () => {
  async function pending(): Promise<{ tenantId: string; reference: string; cents: number }> {
    const tenantId = await readyTenant();
    const planId = await createPayablePlan(`PC-${Math.random()}`);
    const r = await createAttempt(tenantId, ACTOR, await dto(planId));
    return { tenantId, reference: r.reference, cents: r.amountInCents };
  }

  it('pending + APPROVED transaction in the stub → APROBADO', async () => {
    const { tenantId, reference, cents } = await pending();
    stub().sembrarTransaccion(transaction(reference, cents, 'APROBADO', 'APPROVED'));
    const r = await getAttemptStatus(tenantId, reference);
    expect(r.status).toBe('APROBADO');
    expect(r.finishedAt).not.toBeNull();
    expect(r).toHaveProperty('plan.name');
    expect(r).toHaveProperty('totalCop');
  });

  it('two calls within 5 s → a single gateway query', async () => {
    const { tenantId, reference } = await pending();
    const spy = vi.spyOn(stub(), 'buscarPorReferencia');
    await getAttemptStatus(tenantId, reference);
    await getAttemptStatus(tenantId, reference);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('a down gateway does not break it: returns the stored status', async () => {
    const { tenantId, reference } = await pending();
    vi.spyOn(stub(), 'buscarPorReferencia').mockRejectedValue(new Error('Wompi down'));
    const r = await getAttemptStatus(tenantId, reference);
    expect(r.status).toBe('PENDIENTE');
  });

  it('an already terminal payment does not query the gateway', async () => {
    const { tenantId, reference, cents } = await pending();
    stub().sembrarTransaccion(transaction(reference, cents, 'RECHAZADO', 'DECLINED'));
    await getAttemptStatus(tenantId, reference);
    resetThrottleForTests();
    const spy = vi.spyOn(stub(), 'buscarPorReferencia');
    const r = await getAttemptStatus(tenantId, reference);
    expect(r.status).toBe('RECHAZADO');
    expect(spy).not.toHaveBeenCalled();
  });

  it('unknown reference → 404', async () => {
    const { tenantId } = await pending();
    await expect(getAttemptStatus(tenantId, 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('listPayments — HU-BILL-02', () => {
  it('paginates and sorts by createdAt descending', async () => {
    const tenantId = await readyTenant();
    const planId = await createPayablePlan('PH');
    for (const period of ['mensual', 'trimestral'] as const) {
      await createAttempt(tenantId, ACTOR, await dto(planId, period));
    }
    const p1 = await listPayments(tenantId, 1, 1);
    expect(p1.total).toBe(2);
    expect(p1.data).toHaveLength(1);
    expect(p1.data[0]?.period).toBe('trimestral');
    expect(p1.data[0]?.plan.name).toBe('PH');
    const p2 = await listPayments(tenantId, 2, 1);
    expect(p2.data[0]?.period).toBe('mensual');
  });
});
