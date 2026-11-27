import type { IPerfilFiscal } from '../tenant/tenant.types.js';
import type {
  IIntentoEstado,
  IPagoHistorial,
  IPayment,
  IPaymentResponse,
  IPerfilFiscalResponse,
  IPlanCatalogo,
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

// ─── HU-BILL-02 ──────────────────────────────────────────────────────────────────────

/** Lista blanca: el catálogo del tenant NUNCA lleva costeo, margen ni el precio USD de referencia. */
export function aPlanCatalogo(
  plan: IPlanCatalogable,
  precios: IPlanCatalogo['precios'],
): IPlanCatalogo {
  return {
    id: plan._id.toString(),
    nombre: plan.nombre,
    descripcion: plan.descripcion ?? null,
    limites: {
      usuarios: plan.limites.usuarios,
      mensajesMes: plan.limites.mensajesMes,
      leads: plan.limites.leads,
      campanasMes: plan.limites.campanasMes,
    },
    precios,
  };
}

export interface IPlanCatalogable {
  _id: { toString(): string };
  nombre: string;
  descripcion?: string | undefined;
  limites: { usuarios: number; mensajesMes: number; leads: number; campanasMes: number };
}

export function aIntentoEstado(pago: IPaymentResponse, planNombre: string): IIntentoEstado {
  return {
    reference: pago.reference,
    estado: pago.estado,
    periodo: pago.periodo,
    plan: { id: pago.planId, nombre: planNombre },
    totalCop: pago.precio.totalCop,
    finalizadoEn: pago.finalizadoEn,
  };
}

export function aPagoHistorial(pago: IPaymentResponse, planNombre: string): IPagoHistorial {
  return {
    reference: pago.reference,
    estado: pago.estado,
    periodo: pago.periodo,
    plan: { id: pago.planId, nombre: planNombre },
    totalCop: pago.precio.totalCop,
    metodo: pago.metodo,
    createdAt: pago.createdAt,
    finalizadoEn: pago.finalizadoEn,
  };
}

export function aPerfilFiscalResponse(p: IPerfilFiscal | IPerfilFiscalPrecargado): IPerfilFiscalResponse {
  return {
    tipoDocumento: p.tipoDocumento,
    numeroDocumento: p.numeroDocumento,
    dv: p.dv,
    razonSocial: p.razonSocial,
    correoFacturacion: p.correoFacturacion,
    telefono: p.telefono,
    direccion: p.direccion,
    departamento: p.departamento,
    municipio: p.municipio,
    responsabilidadesFiscales: [...p.responsabilidadesFiscales],
    actualizadoEn: p.actualizadoEn ? p.actualizadoEn.toISOString() : null,
  };
}

/** Perfil que se devuelve cuando el tenant aún no guardó uno: no se persiste. */
export type IPerfilFiscalPrecargado = Omit<IPerfilFiscal, 'actualizadoEn'> & {
  actualizadoEn: null;
};
