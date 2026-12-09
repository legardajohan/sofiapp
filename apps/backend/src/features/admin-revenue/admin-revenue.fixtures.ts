import { Types } from 'mongoose';
import type { EstadoSuscripcion, PeriodoCobro } from '@sofiapp/shared';
import { Tenant } from '../tenant/tenant.model.js';
import { Plan } from '../plan/plan.model.js';
import { Subscription } from '../billing/subscription.model.js';
import { Payment } from '../billing/payment.model.js';
import { Invoice } from '../invoicing/invoice.model.js';

/*
 * Test-only fixtures for HU-SAAS-07. Inserted with `Model.collection.insertOne` (the driver, no
 * Mongoose) so dates can be fixed by hand. No production code imports this file.
 */

const dec = (v: string): Types.Decimal128 => Types.Decimal128.fromString(v);

export async function seedPlan(name: string): Promise<Types.ObjectId> {
  const _id = new Types.ObjectId();
  await Plan.collection.insertOne({ _id, nombre: name, activo: true, createdAt: new Date(), updatedAt: new Date() });
  return _id;
}

export async function seedTenant(
  name: string,
  opts: { status?: 'activo' | 'suspendido' | 'prueba'; createdAt?: Date } = {},
): Promise<Types.ObjectId> {
  const _id = new Types.ObjectId();
  const createdAt = opts.createdAt ?? new Date();
  await Tenant.collection.insertOne({
    _id,
    nombre: name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    nit: `NIT-${name}-secret`,
    contacto: { email: `${name.replace(/\s+/g, '')}@pii.test`, telefono: `3009${name.length}77` },
    estado: opts.status ?? 'activo',
    createdAt,
    updatedAt: createdAt,
  });
  return _id;
}

export interface PaymentSeed {
  status?: string;
  period?: PeriodoCobro;
  total?: string;
  base?: string;
  origin?: 'checkout' | 'renewal' | null;
  finishedAt?: Date | null;
  last4?: string;
}

export async function seedPayment(tenantId: Types.ObjectId, p: PaymentSeed = {}): Promise<Types.ObjectId> {
  const _id = new Types.ObjectId();
  await Payment.collection.insertOne({
    _id,
    tenantId,
    reference: `ref-secret-${_id.toString()}`,
    amountInCents: 100,
    currency: 'COP',
    planId: new Types.ObjectId(),
    planVersion: 1,
    periodo: p.period ?? 'mensual',
    precio: {
      totalCop: dec(p.total ?? '100000.00'),
      baseCop: dec(p.base ?? '84033.61'),
      ivaCop: dec('0.00'),
      ivaPct: '19',
    },
    estado: p.status ?? 'APROBADO',
    ...(p.origin === null ? {} : { origin: p.origin ?? 'checkout' }),
    finalizadoEn: p.finishedAt === undefined ? new Date() : p.finishedAt,
    fiscalData: { legalName: 'Razon Social Secreta', documentNumber: '900123456', billingEmail: 'fiscal@pii.test' },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return _id;
}

export interface SubscriptionSeed {
  status?: EstadoSuscripcion;
  planId?: Types.ObjectId | null;
  period?: PeriodoCobro | null;
  validUntil?: Date | null;
  origin?: 'pago' | 'manual' | null;
  lastPaymentId?: Types.ObjectId | null;
  autoRenew?: boolean;
  renewalIssue?: 'price_missing' | 'plan_inactive' | null;
}

export async function seedSubscription(tenantId: Types.ObjectId, s: SubscriptionSeed = {}): Promise<void> {
  await Subscription.collection.insertOne({
    tenantId,
    estado: s.status ?? 'activa',
    planId: s.planId ?? null,
    periodo: s.period ?? null,
    vigenciaHasta: s.validUntil ?? null,
    origen: s.origin ?? null,
    ultimoPagoId: s.lastPaymentId ?? null,
    renovacionAutomatica: s.autoRenew ?? false,
    renewalIssue: s.renewalIssue ? { code: s.renewalIssue, detectedAt: new Date() } : null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

export async function seedInvoice(
  tenantId: Types.ObjectId,
  opts: { status?: 'pending_issue' | 'issued'; total?: string; createdAt: Date },
): Promise<void> {
  await Invoice.collection.insertOne({
    tenantId,
    paymentId: new Types.ObjectId(),
    status: opts.status ?? 'pending_issue',
    totalAmount: dec(opts.total ?? '100000.00'),
    buyer: { legalName: 'Comprador Secreto SAS', documentNumber: '800999888' },
    createdAt: opts.createdAt,
    updatedAt: opts.createdAt,
  });
}
