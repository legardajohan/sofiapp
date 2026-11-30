import { describe, it, expect, beforeEach } from 'vitest';
import mongoose, { Types } from 'mongoose';
import type { ClientSession } from 'mongoose';
import type { PeriodoCobro } from '@sofiapp/shared';
import { createScoped } from '../../repositories/base.repository.js';
import { crearTenant } from '../pendiente/pendiente.fixtures.js';
import { Plan } from '../plan/plan.model.js';
import { Payment } from './payment.model.js';
import { Tenant } from '../tenant/tenant.model.js';
import { buildPlanAssignment } from '../tenant/tenant.service.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { createPayablePlan, createTenantWithPrincipal } from './billing.test-helpers.js';
import { crearPagoPendiente, obtenerPago, transicionarPago } from './payment.service.js';
import { Subscription } from './subscription.model.js';
import {
  activateSubscriptionFromPayment,
  activateSubscriptionManually,
  changeSubscriptionPlan,
  getAdminSubscription,
  obtenerSuscripcion,
} from './subscription.service.js';
import type { IActivationResult } from './billing.types.js';

describe('HT-PAY-04 — subscription.service', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  it('sin documento → sin_plan y no escribe nada', async () => {
    const tenant = (await crearTenant('Acme')).toHexString();
    const s = await obtenerSuscripcion(tenant);
    expect(s.estado).toBe('sin_plan');
    expect(s.renovacionAutomatica).toBe(false);
    expect(await Subscription.countDocuments({})).toBe(0);
  });

  it('con documento devuelve sus valores serializados', async () => {
    const tenantId = await crearTenant('Acme');
    const planId = new Types.ObjectId();
    await createScoped(Subscription, tenantId, {
      estado: 'activa',
      planId,
      planVersion: 2,
      periodo: 'anual',
      vigenciaDesde: new Date('2026-11-01T00:00:00Z'),
      vigenciaHasta: new Date('2027-11-01T00:00:00Z'),
      origen: 'pago',
    });
    const s = await obtenerSuscripcion(tenantId.toHexString());
    expect(s).toMatchObject({
      estado: 'activa',
      planId: planId.toHexString(),
      planVersion: 2,
      periodo: 'anual',
      origen: 'pago',
      vigenciaHasta: '2027-11-01T00:00:00.000Z',
    });
  });

  it('una suscripción por tenant (índice único)', async () => {
    const tenantId = await crearTenant('Acme');
    await createScoped(Subscription, tenantId, {});
    await expect(createScoped(Subscription, tenantId, {})).rejects.toMatchObject({ code: 11000 });
  });
});

describe('HU-BILL-03 — subscription activation', () => {
  const NOW = new Date('2026-11-28T12:00:00.000Z');

  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  async function inTx<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await mongoose.startSession();
    try {
      let out: T | undefined;
      await session.withTransaction(async () => {
        out = await fn(session);
      });
      return out as T;
    } finally {
      await session.endSession();
    }
  }

  async function approvedPayment(
    tenantId: string,
    planId: string,
    overrides: { periodo?: PeriodoCobro; planVersion?: number } = {},
  ): Promise<string> {
    const p = await crearPagoPendiente(
      tenantId,
      dtoPago({
        planId,
        periodo: overrides.periodo ?? 'trimestral',
        planVersion: overrides.planVersion ?? 1,
      }),
    );
    await transicionarPago(tenantId, p._id, 'APROBADO', { origen: 'webhook' });
    return p._id;
  }

  async function activateFromPayment(
    tenantId: string,
    paymentId: string,
    planId: string,
  ): Promise<IActivationResult> {
    const payment = await obtenerPago(tenantId, paymentId);
    const assignment = await buildPlanAssignment(planId, {
      requireActive: false,
      planVersion: payment.planVersion,
    });
    return inTx((session) =>
      activateSubscriptionFromPayment(tenantId, paymentId, { session, assignment, now: NOW }),
    );
  }

  it('payment without a previous document: upserts an active subscription with the payment snapshot', async () => {
    const { tenantId } = await createTenantWithPrincipal('prueba');
    const planId = await createPayablePlan();
    const paymentId = await approvedPayment(tenantId, planId, { planVersion: 7 });

    const r = await activateFromPayment(tenantId, paymentId, planId);

    expect(r.outcome).toBe('activated');
    expect(r.subscription).toMatchObject({
      estado: 'activa',
      planId,
      planVersion: 7,
      periodo: 'trimestral',
      origen: 'pago',
      ultimoPagoId: paymentId,
      activatedBy: null,
      vigenciaDesde: NOW.toISOString(),
      vigenciaHasta: '2027-02-28T12:00:00.000Z',
    });
    expect(r.subscription.activatedAt).toBe(NOW.toISOString());
    const tenant = await Tenant.findById(tenantId).lean();
    expect(tenant?.planId?.toString()).toBe(planId);
    expect(tenant?.planContratadoVersion).toBe(7);
    expect(tenant?.estado).toBe('activo');
  });

  it('the same payment twice: already_applied and a single period summed (D2)', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planId = await createPayablePlan();
    const paymentId = await approvedPayment(tenantId, planId);

    await activateFromPayment(tenantId, paymentId, planId);
    const second = await activateFromPayment(tenantId, paymentId, planId);

    expect(second.outcome).toBe('already_applied');
    expect(second.subscription.vigenciaHasta).toBe('2027-02-28T12:00:00.000Z');
    expect(await Subscription.countDocuments({})).toBe(1);
  });

  it('renewal before expiry sums from vigenciaHasta; payment on an expired one counts from now', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planId = await createPayablePlan();
    await createScoped(Subscription, tenantId, {
      estado: 'activa',
      planId: new Types.ObjectId(planId),
      planVersion: 1,
      periodo: 'mensual',
      vigenciaDesde: new Date('2026-11-01T00:00:00Z'),
      vigenciaHasta: new Date('2026-12-15T00:00:00Z'),
      origen: 'pago',
    });
    const first = await activateFromPayment(
      tenantId,
      await approvedPayment(tenantId, planId),
      planId,
    );
    expect(first.subscription.vigenciaDesde).toBe('2026-11-01T00:00:00.000Z');
    expect(first.subscription.vigenciaHasta).toBe('2027-03-15T00:00:00.000Z');

    await Subscription.updateOne(
      { tenantId },
      { $set: { estado: 'vencida', vigenciaHasta: new Date('2026-06-01T00:00:00Z') } },
    );
    const second = await activateFromPayment(
      tenantId,
      await approvedPayment(tenantId, planId, { periodo: 'mensual' }),
      planId,
    );
    expect(second.subscription.vigenciaDesde).toBe(NOW.toISOString());
    expect(second.subscription.vigenciaHasta).toBe('2026-12-28T12:00:00.000Z');
  });

  it.each([
    ['prueba', 'activo'],
    ['activo', 'activo'],
    ['suspendido', 'suspendido'],
  ] as const)('tenant %s ends %s (D5)', async (from, to) => {
    const { tenantId } = await createTenantWithPrincipal(from);
    const planId = await createPayablePlan();
    const r = await activateFromPayment(tenantId, await approvedPayment(tenantId, planId), planId);
    expect(r.tenantStatus).toBe(to);
    expect((await Tenant.findById(tenantId).lean())?.estado).toBe(to);
    expect(r.subscription.estado).toBe('activa');
  });

  it('a payment for a plan that is no longer active still activates', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planId = await createPayablePlan();
    await Plan.updateOne({ _id: planId }, { $set: { activo: false } });
    const r = await activateFromPayment(tenantId, await approvedPayment(tenantId, planId), planId);
    expect(r.outcome).toBe('activated');
  });

  it('a payment of B passed with the tenantId of A: 404 and no writes', async () => {
    const a = await createTenantWithPrincipal('activo');
    const b = await createTenantWithPrincipal('activo');
    const planId = await createPayablePlan();
    const paymentOfB = await approvedPayment(b.tenantId, planId);
    await expect(activateFromPayment(a.tenantId, paymentOfB, planId)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(await Subscription.countDocuments({})).toBe(0);
  });

  it('manual activation with a period without price: active, origen manual, audit, ultimoPagoId untouched', async () => {
    const { tenantId } = await createTenantWithPrincipal('prueba');
    const planId = await createPayablePlan('P', { mensual: '119000' });
    const lastPayment = new Types.ObjectId();
    await createScoped(Subscription, tenantId, { ultimoPagoId: lastPayment });
    const actor = new Types.ObjectId().toHexString();

    const r = await activateSubscriptionManually(tenantId, planId, 'anual', actor);

    expect(r.subscription).toMatchObject({
      estado: 'activa',
      periodo: 'anual',
      origen: 'manual',
      activatedBy: actor,
      ultimoPagoId: lastPayment.toHexString(),
    });
    expect(r.tenantStatus).toBe('activo');
  });

  it('two simultaneous manual activations both land: each period is summed once (CAS + retry)', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planId = await createPayablePlan();
    const actor = new Types.ObjectId().toHexString();
    await createScoped(Subscription, tenantId, {
      estado: 'activa',
      vigenciaDesde: new Date('2026-11-01T00:00:00Z'),
      vigenciaHasta: new Date('2099-01-15T00:00:00Z'),
    });
    await Promise.all([
      activateSubscriptionManually(tenantId, planId, 'mensual', actor),
      activateSubscriptionManually(tenantId, planId, 'mensual', actor),
    ]);
    const sub = await Subscription.findOne({ tenantId }).lean();
    expect(sub?.vigenciaHasta?.toISOString()).toBe('2099-03-15T00:00:00.000Z');
  });

  it('manual over a vigente subscription sums; inactive plan is 409; unknown tenant 404', async () => {
    const { tenantId } = await createTenantWithPrincipal('suspendido');
    const planId = await createPayablePlan();
    const actor = new Types.ObjectId().toHexString();
    const first = await activateSubscriptionManually(tenantId, planId, 'mensual', actor);
    const second = await activateSubscriptionManually(tenantId, planId, 'mensual', actor);
    expect(second.subscription.vigenciaDesde).toBe(first.subscription.vigenciaDesde);
    expect(new Date(second.subscription.vigenciaHasta ?? '').getTime()).toBeGreaterThan(
      new Date(first.subscription.vigenciaHasta ?? '').getTime(),
    );
    expect(second.tenantStatus).toBe('suspendido');

    await Plan.updateOne({ _id: planId }, { $set: { activo: false } });
    await expect(
      activateSubscriptionManually(tenantId, planId, 'mensual', actor),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      activateSubscriptionManually(new Types.ObjectId().toHexString(), planId, 'mensual', actor),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('HU-SAAS-05 — changeSubscriptionPlan / getAdminSubscription', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  const SINCE = new Date('2026-11-01T00:00:00Z');
  const UNTIL = new Date('2099-01-15T00:00:00Z');

  async function activeSubscription(
    tenantId: string,
    planId: string,
    estado: 'activa' | 'vencida' = 'activa',
  ): Promise<Types.ObjectId> {
    const lastPayment = new Types.ObjectId();
    await createScoped(Subscription, tenantId, {
      estado,
      planId: new Types.ObjectId(planId),
      planVersion: 1,
      periodo: 'trimestral',
      vigenciaDesde: SINCE,
      vigenciaHasta: UNTIL,
      origen: 'manual',
      ultimoPagoId: lastPayment,
      activatedBy: new Types.ObjectId(),
      activatedAt: SINCE,
    });
    return lastPayment;
  }

  it('changes only plan, version and audit; period, validity, status, origin and activation stay', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planA = await createPayablePlan('A');
    const planB = await createPayablePlan('B');
    await activeSubscription(tenantId, planA);
    const before = await Subscription.findOne({ tenantId }).lean();
    const actor = new Types.ObjectId().toHexString();

    const result = await changeSubscriptionPlan(tenantId, planB, actor);

    const after = await Subscription.findOne({ tenantId }).lean();
    expect(result.planId).toBe(planB);
    expect(result.planChangedBy).toBe(actor);
    expect(result.planChangedAt).not.toBeNull();
    expect(after?.planId?.toString()).toBe(planB);
    for (const key of [
      'periodo',
      'vigenciaDesde',
      'vigenciaHasta',
      'estado',
      'origen',
      'ultimoPagoId',
      'activatedBy',
      'activatedAt',
    ] as const) {
      expect(after?.[key]).toEqual(before?.[key]);
    }
    const tenant = await Tenant.findById(tenantId).lean();
    expect(tenant?.planId?.toString()).toBe(planB);
    expect(tenant?.estado).toBe('activo');
    expect(await Payment.countDocuments({})).toBe(0);
  });

  it('a vencida subscription changes plan and stays vencida with the same validity', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planA = await createPayablePlan('A');
    const planB = await createPayablePlan('B');
    await activeSubscription(tenantId, planA, 'vencida');

    const result = await changeSubscriptionPlan(tenantId, planB, new Types.ObjectId().toHexString());

    expect(result.estado).toBe('vencida');
    expect(result.vigenciaHasta).toBe(UNTIL.toISOString());
  });

  it('rejects without subscription, same plan, inactive plan and unknown tenant; writes nothing', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planA = await createPayablePlan('A');
    const planB = await createPayablePlan('B');
    const actor = new Types.ObjectId().toHexString();

    await expect(changeSubscriptionPlan(tenantId, planB, actor)).rejects.toMatchObject({
      statusCode: 409,
      message: 'La empresa no tiene un plan activo. Actívalo primero.',
    });
    expect(await Subscription.countDocuments({})).toBe(0);

    await activeSubscription(tenantId, planA);
    await expect(changeSubscriptionPlan(tenantId, planA, actor)).rejects.toMatchObject({
      statusCode: 409,
      message: 'La empresa ya tiene ese plan.',
    });

    await Plan.updateOne({ _id: planB }, { $set: { activo: false } });
    await expect(changeSubscriptionPlan(tenantId, planB, actor)).rejects.toMatchObject({
      statusCode: 409,
      message: 'Plan no disponible.',
    });
    await expect(
      changeSubscriptionPlan(new Types.ObjectId().toHexString(), planA, actor),
    ).rejects.toMatchObject({ statusCode: 404 });

    const sub = await Subscription.findOne({ tenantId }).lean();
    expect(sub?.planId?.toString()).toBe(planA);
    expect(sub?.planChangedAt).toBeNull();
  });

  it('a simultaneous activation and plan change both land: validity summed once, no torn write', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planA = await createPayablePlan('A');
    const planB = await createPayablePlan('B');
    await activeSubscription(tenantId, planA);
    const actor = new Types.ObjectId().toHexString();

    await Promise.all([
      activateSubscriptionManually(tenantId, planA, 'mensual', actor),
      changeSubscriptionPlan(tenantId, planB, actor),
    ]);

    const sub = await Subscription.findOne({ tenantId }).lean();
    expect(sub?.vigenciaHasta?.toISOString()).toBe('2099-02-15T00:00:00.000Z');
  });

  it('getAdminSubscription returns the audit; without a document it is sin_plan and writes nothing', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const planA = await createPayablePlan('A');

    const none = await getAdminSubscription(tenantId);
    expect(none).toMatchObject({
      estado: 'sin_plan',
      activatedBy: null,
      activatedAt: null,
      planChangedBy: null,
      planChangedAt: null,
    });
    expect(await Subscription.countDocuments({})).toBe(0);

    await activeSubscription(tenantId, planA);
    const read = await getAdminSubscription(tenantId);
    expect(read.estado).toBe('activa');
    expect(read.activatedAt).toBe(SINCE.toISOString());

    await expect(getAdminSubscription(new Types.ObjectId().toHexString())).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
