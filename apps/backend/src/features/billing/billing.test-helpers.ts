import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Plan } from '../plan/plan.model.js';
import { Tenant } from '../tenant/tenant.model.js';
import { Subscription } from './subscription.model.js';
import { findOneAndUpdateScoped } from '../../repositories/base.repository.js';
import { crearUsuario } from '../users/user.test-helpers.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { StubPaymentProvider } from '../../integrations/payments/stub-payment.provider.js';
import type { TransaccionProveedor } from '../../integrations/payments/payment-provider.interface.js';
import { env } from '../../config/env.js';
import { calculateNitCheckDigit } from '../../utils/nit-dv.js';
import type { EstadoSuscripcion } from '@sofiapp/shared';
import type { IAcceptancesDTO, SaveFiscalProfileDTO } from './billing.types.js';

// HU-BILL-02 test utilities. Not a test.

export const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
export const CSRF = 'test-csrf-token';

export const PLAN_LIMITS = {
  usuarios: 3,
  administradores: 3,
  mensajesMes: 1000,
  leads: 500,
  campanasMes: 2,
};

export function tokenFor(userId: string, tenantId: string): string {
  return jwt.sign(
    {
      sub: userId,
      tenantId,
      email: 'a@a.com',
      nombre: 'A',
      rol: 'admin',
      rolEmpresa: 'administrador',
      activo: true,
    },
    SECRET,
    { expiresIn: '1h' },
  );
}

export const cookie = (t: string): Record<string, string | string[]> => ({
  Cookie: [`token=${t}`, `csrfToken=${CSRF}`],
  'X-CSRF-Token': CSRF,
});

export interface TenantWithPrincipal {
  tenantId: string;
  principalId: string;
  token: string;
}

export async function createTenantWithPrincipal(
  status: 'activo' | 'prueba' | 'suspendido' = 'activo',
  nit?: string,
): Promise<TenantWithPrincipal> {
  const id = new Types.ObjectId();
  await Tenant.collection.insertOne({
    _id: id,
    nombre: `Empresa-${id.toHexString()}`,
    slug: `e-${id.toHexString()}`,
    contacto: { email: 'c@c.com', telefono: '3000000000' },
    estado: status,
    ...(nit ? { nit } : {}),
  });
  const tenantId = id.toHexString();
  const principal = await crearUsuario(tenantId, { esPrincipal: true });
  return { tenantId, principalId: principal.id, token: tokenFor(principal.id, tenantId) };
}

export function validProfile(overrides: Partial<SaveFiscalProfileDTO> = {}): SaveFiscalProfileDTO {
  return {
    documentType: 'NIT',
    documentNumber: '900123456',
    checkDigit: calculateNitCheckDigit('900123456'),
    legalName: 'Empresa de Prueba SAS',
    billingEmail: 'facturacion@empresa.co',
    phone: '3001234567',
    address: 'Calle 1 # 2-3',
    state: 'Antioquia',
    city: 'Medellín',
    taxResponsibilities: ['R-99-PN'],
    ...overrides,
  };
}

export async function createPayablePlan(
  name = `Plan-${new Types.ObjectId().toHexString()}`,
  prices: Record<string, string> = { mensual: '119000', trimestral: '321300' },
  extra: { tier?: number; active?: boolean; perfilesPermitidos?: string[] } = {},
): Promise<string> {
  const plan = await Plan.create({
    nombre: name,
    limites: PLAN_LIMITS,
    precio: 30,
    costoEstimado: 12,
    precios: prices,
    activo: extra.active ?? true,
    ...(extra.tier !== undefined ? { tier: extra.tier } : {}),
    ...(extra.perfilesPermitidos ? { perfilesPermitidos: extra.perfilesPermitidos } : {}),
  });
  return plan._id.toString();
}

export function stub(): StubPaymentProvider {
  return getPaymentProvider() as StubPaymentProvider;
}

/** Acceptances equal to the current ones (env versions). */
export function currentAcceptances(): IAcceptancesDTO {
  return {
    sofiTermsVersion: env.LEGAL_TERMS_VERSION,
    dataPolicyVersion: env.LEGAL_POLICY_VERSION,
  };
}

export function transaction(
  reference: string,
  amountInCents: number,
  estado: TransaccionProveedor['estado'],
  providerStatus: string,
  id = `tx-${new Types.ObjectId().toHexString()}`,
): TransaccionProveedor {
  return {
    id,
    reference,
    estado,
    estadoProveedor: providerStatus,
    amountInCents,
    currency: 'COP',
    metodo: 'CARD',
    detalle: null,
  };
}

/** Writes the subscription in the given state (scoped upsert), for the gating tests. */
export async function setSubscriptionState(
  tenantId: string,
  state: { estado: EstadoSuscripcion; vigenciaHasta: Date | null },
): Promise<void> {
  await findOneAndUpdateScoped(
    Subscription,
    tenantId,
    {},
    { $set: { estado: state.estado, vigenciaHasta: state.vigenciaHasta } },
    { upsert: true },
  ).exec();
}

/**
 * Leaves the tenant enabled (ADR 0025): creates a minimal `activo` Tenant if missing and upserts an
 * `activa` subscription valid for one year. For tests that are not about gating.
 */
export async function enableTenantForTest(tenantId: string, now: Date = new Date()): Promise<void> {
  const id = new Types.ObjectId(tenantId);
  await Tenant.collection.updateOne(
    { _id: id },
    {
      $setOnInsert: {
        nombre: `Empresa-${tenantId}`,
        slug: `e-${tenantId}`,
        contacto: { email: 'c@c.com', telefono: '3000000000' },
        estado: 'activo',
      },
    },
    { upsert: true },
  );
  await setSubscriptionState(tenantId, {
    estado: 'activa',
    vigenciaHasta: new Date(now.getTime() + 365 * 86_400_000),
  });
}

/** A fresh tenant id with a current plan: for "another tenant" tokens in isolation tests. */
export async function enabledRandomTenantId(): Promise<string> {
  const id = new Types.ObjectId().toHexString();
  await enableTenantForTest(id);
  return id;
}
