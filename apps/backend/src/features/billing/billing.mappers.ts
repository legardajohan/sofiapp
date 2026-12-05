import type { IInvoiceSummary } from '../invoicing/invoice.types.js';
import type { IFiscalProfile } from '../tenant/tenant.types.js';
import type {
  IAdminSubscriptionResponse,
  IAttemptStatus,
  ICatalogPlan,
  IFiscalProfileResponse,
  IPaymentHistoryItem,
  IPayment,
  IPaymentMethod,
  IPaymentMethodResponse,
  IPaymentResponse,
  ISubscription,
  ISubscriptionResponse,
} from './billing.types.js';

type PagoLean = IPayment & { _id: { toString(): string } };

/** Decimal128 → string (ADR 0005 §3): el JSON nunca lleva dinero como `number`. */
export function aPaymentResponse(pago: PagoLean): IPaymentResponse {
  return {
    _id: pago._id.toString(),
    reference: pago.reference,
    estado: pago.estado,
    amountInCents: pago.amountInCents,
    currency: pago.currency,
    planId: pago.planId.toString(),
    planVersion: pago.planVersion,
    periodo: pago.periodo,
    precio: {
      totalCop: pago.precio.totalCop.toString(),
      baseCop: pago.precio.baseCop.toString(),
      ivaCop: pago.precio.ivaCop.toString(),
      ivaPct: pago.precio.ivaPct,
    },
    metodo: pago.metodo,
    expiraEn: pago.expiraEn.toISOString(),
    finalizadoEn: pago.finalizadoEn ? pago.finalizadoEn.toISOString() : null,
    createdAt: pago.createdAt.toISOString(),
    origin: pago.origin ?? 'checkout',
  };
}

export const SUSCRIPCION_SIN_PLAN: ISubscriptionResponse = {
  estado: 'sin_plan',
  planId: null,
  planVersion: null,
  periodo: null,
  vigenciaDesde: null,
  vigenciaHasta: null,
  origen: null,
  ultimoPagoId: null,
  renovacionAutomatica: false,
};

export function aSubscriptionResponse(s: ISubscription): ISubscriptionResponse {
  return {
    estado: s.estado,
    planId: s.planId ? s.planId.toString() : null,
    planVersion: s.planVersion,
    periodo: s.periodo,
    vigenciaDesde: s.vigenciaDesde ? s.vigenciaDesde.toISOString() : null,
    vigenciaHasta: s.vigenciaHasta ? s.vigenciaHasta.toISOString() : null,
    origen: s.origen,
    ultimoPagoId: s.ultimoPagoId ? s.ultimoPagoId.toString() : null,
    renovacionAutomatica: s.renovacionAutomatica,
  };
}

/** Superadmin view: the tenant-facing response plus the activation audit fields. */
export function toAdminSubscriptionResponse(s: ISubscription): IAdminSubscriptionResponse {
  return {
    ...aSubscriptionResponse(s),
    activatedBy: s.activatedBy ? s.activatedBy.toString() : null,
    activatedAt: s.activatedAt ? s.activatedAt.toISOString() : null,
    planChangedBy: s.planChangedBy ? s.planChangedBy.toString() : null,
    planChangedAt: s.planChangedAt ? s.planChangedAt.toISOString() : null,
  };
}

/** Superadmin read of a tenant with no subscription document: nothing is written. */
export const ADMIN_SUBSCRIPTION_NONE: IAdminSubscriptionResponse = {
  ...SUSCRIPCION_SIN_PLAN,
  activatedBy: null,
  activatedAt: null,
  planChangedBy: null,
  planChangedAt: null,
};

// ─── HU-BILL-02 ──────────────────────────────────────────────────────────────────────

/** Allow-list: the tenant catalog NEVER carries costing, margin or the reference USD price. */
export function toCatalogPlan(plan: ICatalogablePlan, prices: ICatalogPlan['prices']): ICatalogPlan {
  return {
    id: plan._id.toString(),
    name: plan.nombre,
    description: plan.descripcion ?? null,
    limits: {
      users: plan.limites.usuarios,
      admins: plan.limites.administradores,
      messagesPerMonth: plan.limites.mensajesMes,
      leads: plan.limites.leads,
      campaignsPerMonth: plan.limites.campanasMes,
    },
    // Only counted: the list of profiles is never copied to the response.
    profileCount: plan.perfilesPermitidos?.length ?? 0,
    prices,
    tier: plan.tier ?? null,
    featured: plan.featured ?? false,
  };
}

/** Legacy `Plan` document fields (Spanish) read at the boundary only. */
export interface ICatalogablePlan {
  _id: { toString(): string };
  nombre: string;
  descripcion?: string | undefined;
  limites: {
    usuarios: number;
    administradores: number;
    mensajesMes: number;
    leads: number;
    campanasMes: number;
  };
  perfilesPermitidos?: readonly unknown[] | undefined;
  tier?: number | undefined;
  featured?: boolean | undefined;
}

export function toAttemptStatus(
  payment: IPaymentResponse,
  planName: string,
  pendingReactivation: boolean,
): IAttemptStatus {
  return {
    reference: payment.reference,
    status: payment.estado,
    period: payment.periodo,
    plan: { id: payment.planId, name: planName },
    totalCop: payment.precio.totalCop,
    finishedAt: payment.finalizadoEn,
    pendingReactivation,
  };
}

export function toPaymentHistoryItem(
  payment: IPaymentResponse,
  planName: string,
  invoice: IInvoiceSummary | null,
): IPaymentHistoryItem {
  return {
    reference: payment.reference,
    status: payment.estado,
    period: payment.periodo,
    plan: { id: payment.planId, name: planName },
    totalCop: payment.precio.totalCop,
    method: payment.metodo,
    createdAt: payment.createdAt,
    finishedAt: payment.finalizadoEn,
    origin: payment.origin,
    invoice,
  };
}

export function toFiscalProfileResponse(
  p: IFiscalProfile | IPrefilledFiscalProfile,
): IFiscalProfileResponse {
  return {
    documentType: p.documentType,
    documentNumber: p.documentNumber,
    checkDigit: p.checkDigit,
    legalName: p.legalName,
    billingEmail: p.billingEmail,
    phone: p.phone,
    address: p.address,
    state: p.state,
    city: p.city,
    taxResponsibilities: [...p.taxResponsibilities],
    updatedAt: p.updatedAt ? p.updatedAt.toISOString() : null,
  };
}

/** Profile returned when the tenant has not saved one yet: it is not persisted. */
export type IPrefilledFiscalProfile = Omit<IFiscalProfile, 'updatedAt'> & { updatedAt: null };

// ─── HU-BILL-04 ──────────────────────────────────────────────────────────────────────

/** Allow-list: never the Wompi source id, the acceptance tokens or who saved it. */
export function toPaymentMethodResponse(
  m: Pick<IPaymentMethod, 'brand' | 'last4' | 'expMonth' | 'expYear' | 'createdAt'> & {
    _id: { toString(): string };
  },
): IPaymentMethodResponse {
  return {
    id: m._id.toString(),
    brand: m.brand,
    last4: m.last4,
    expMonth: m.expMonth,
    expYear: m.expYear,
    createdAt: m.createdAt.toISOString(),
  };
}
