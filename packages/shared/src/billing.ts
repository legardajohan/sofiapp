/**
 * Vocabulario de la pasarela de pagos (HT-PAY-04, ADR 0021). Vive en `shared` porque el frontend
 * de HU-BILL-02 pinta los mismos periodos y estados que valida el backend.
 *
 * Cuatro periodos (D5 de ADR 0021, enmendada por ADR 0023): mensual, trimestral, semestral y anual.
 */
export const PERIODOS_COBRO = ['mensual', 'trimestral', 'semestral', 'anual'] as const;
export type PeriodoCobro = (typeof PERIODOS_COBRO)[number];

/**
 * Minimum charge price per period, in COP with VAT included (HU-SAAS-06). Applies to every period
 * that has a price. Business floor set by Johan so a price loaded in USD never reaches Wompi.
 */
export const MIN_PLAN_PRICE_COP = 10_000;

export const MESES_POR_PERIODO_COBRO: Readonly<Record<PeriodoCobro, number>> = {
  mensual: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

export const ESTADOS_PAGO = [
  'PENDIENTE',
  'APROBADO',
  'RECHAZADO',
  'ANULADO',
  'ERROR',
  'EXPIRADO',
] as const;
export type EstadoPago = (typeof ESTADOS_PAGO)[number];

/** Estados de los que un pago no sale nunca: son inmutables. */
export const ESTADOS_PAGO_TERMINALES = [
  'APROBADO',
  'RECHAZADO',
  'ANULADO',
  'ERROR',
  'EXPIRADO',
] as const;
export type EstadoPagoTerminal = (typeof ESTADOS_PAGO_TERMINALES)[number];

export const ESTADOS_SUSCRIPCION = ['sin_plan', 'activa', 'vencida'] as const;
export type EstadoSuscripcion = (typeof ESTADOS_SUSCRIPCION)[number];

/** Stable `code` of the 402 returned when the tenant is not enabled (ADR 0025 §4). Defined with the
 * access codes so mobile and the shared client packages read it without billing (ADR 0027 D6). */
export { SUBSCRIPTION_REQUIRED_CODE } from './access-errors.js';

export const ORIGENES_SUSCRIPCION = ['pago', 'manual'] as const;
export type OrigenSuscripcion = (typeof ORIGENES_SUSCRIPCION)[number];

/** Tenant fiscal profile used for the DIAN invoice (HU-BILL-02). */
export const FISCAL_DOCUMENT_TYPES = ['NIT', 'CC', 'CE', 'PP'] as const;
export type FiscalDocumentType = (typeof FISCAL_DOCUMENT_TYPES)[number];

/** RUT tax-responsibility codes (closed list). `R-99-PN` means "not applicable / other". */
export const TAX_RESPONSIBILITIES = ['O-13', 'O-15', 'O-23', 'O-47', 'R-99-PN'] as const;
export type TaxResponsibility = (typeof TAX_RESPONSIBILITIES)[number];
