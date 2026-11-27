/**
 * Vocabulario de la pasarela de pagos (HT-PAY-04, ADR 0021). Vive en `shared` porque el frontend
 * de HU-BILL-02 pinta los mismos periodos y estados que valida el backend.
 *
 * Cuatro periodos (D5 de ADR 0021, enmendada por ADR 0023): mensual, trimestral, semestral y anual.
 */
export const PERIODOS_COBRO = ['mensual', 'trimestral', 'semestral', 'anual'] as const;
export type PeriodoCobro = (typeof PERIODOS_COBRO)[number];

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

export const ORIGENES_SUSCRIPCION = ['pago', 'manual'] as const;
export type OrigenSuscripcion = (typeof ORIGENES_SUSCRIPCION)[number];

/** Perfil fiscal del tenant para la factura DIAN (HU-BILL-02). */
export const TIPOS_DOCUMENTO_FISCAL = ['NIT', 'CC', 'CE', 'PP'] as const;
export type TipoDocumentoFiscal = (typeof TIPOS_DOCUMENTO_FISCAL)[number];

/** Códigos de responsabilidad fiscal del RUT (lista cerrada). `R-99-PN`: no aplica / otros. */
export const RESPONSABILIDADES_FISCALES = ['O-13', 'O-15', 'O-23', 'O-47', 'R-99-PN'] as const;
export type ResponsabilidadFiscal = (typeof RESPONSABILIDADES_FISCALES)[number];
