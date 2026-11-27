import type { Document, Types } from 'mongoose';
import type {
  EstadoPago,
  EstadoPagoTerminal,
  EstadoSuscripcion,
  OrigenSuscripcion,
  PeriodoCobro,
} from '@sofiapp/shared';
import type { IPerfilFiscal } from '../tenant/tenant.types.js';
import type {
  EventoProveedor,
  TokensAceptacion,
} from '../../integrations/payments/payment-provider.interface.js';

/**
 * Dominio de la pasarela de pagos (HT-PAY-04, ADR 0021/0022). Los endpoints del tenant
 * (`/api/billing/*`) son de HU-BILL-02; el webhook, de HT-PAY-02.
 */

/** Perfil fiscal congelado en el pago (sin `actualizadoEn`). */
export type IDatosFiscales = Omit<IPerfilFiscal, 'actualizadoEn'>;

export interface IAceptaciones {
  /** `presigned_acceptance.acceptance_token` de Wompi. */
  tokenAceptacionWompi: string;
  /** `presigned_personal_data_auth.acceptance_token` de Wompi. */
  tokenDatosPersonalesWompi: string;
  versionTerminosSofi: string;
  versionPoliticaDatos: string;
  aceptadoEn: Date;
  ip: string;
}

export type OrigenTransicion = 'webhook' | 'conciliacion' | 'consulta';

export interface ISubscription {
  tenantId: Types.ObjectId;
  estado: EstadoSuscripcion;
  planId: Types.ObjectId | null;
  planVersion: number | null;
  periodo: PeriodoCobro | null;
  vigenciaDesde: Date | null;
  vigenciaHasta: Date | null;
  origen: OrigenSuscripcion | null;
  ultimoPagoId: Types.ObjectId | null;
  /** Reservado para HU-BILL-04. */
  renovacionAutomatica: boolean;
}
export interface ISubscriptionDocument extends ISubscription, Document {}

export interface IPrecioPago {
  totalCop: Types.Decimal128;
  baseCop: Types.Decimal128;
  ivaCop: Types.Decimal128;
  ivaPct: string;
}

export interface IPayment {
  tenantId: Types.ObjectId;
  /** Opaca y aleatoria (D8); única global. */
  reference: string;
  providerTransactionId: string | null;
  /** Entero: lo que se firma y se cobra en Wompi. */
  amountInCents: number;
  currency: 'COP';
  planId: Types.ObjectId;
  planVersion: number;
  periodo: PeriodoCobro;
  /** Snapshot inmutable del precio (no retroactividad). */
  precio: IPrecioPago;
  estado: EstadoPago;
  /** `payment_method_type` de Wompi (CARD, PSE, NEQUI…). */
  metodo: string | null;
  detalleProveedor: string | null;
  aceptaciones: IAceptaciones;
  /** Snapshot fiscal para la factura DIAN (HU-BILL-02). Ausente solo en pagos anteriores. */
  datosFiscales?: IDatosFiscales;
  expiraEn: Date;
  /** userId del usuario principal (AUTH-05). */
  intentadoPor: Types.ObjectId;
  finalizadoEn: Date | null;
  origenTransicion: OrigenTransicion | null;
  createdAt: Date;
}
export interface IPaymentDocument extends IPayment, Document {}

export type ResultadoEvento =
  | 'aplicado'
  | 'sin_cambio'
  | 'rechazado_transicion'
  | 'monto_no_coincide'
  | 'referencia_desconocida'
  | 'requiere_revision'
  | 'error';

export const RESULTADOS_EVENTO: readonly ResultadoEvento[] = [
  'aplicado',
  'sin_cambio',
  'rechazado_transicion',
  'monto_no_coincide',
  'referencia_desconocida',
  'requiere_revision',
  'error',
];

/**
 * Log global append-only. No guarda el cuerpo crudo del evento (trae correo y teléfono del
 * pagador). `tenantId` es nulo hasta resolverse por referencia (ADR 0022).
 */
export interface IPaymentEvent {
  claveIdempotencia: string;
  evento: string;
  transaccionId: string | null;
  estadoReportado: string | null;
  reference: string | null;
  amountInCents: number | null;
  currency: string | null;
  entorno: 'test' | 'prod' | null;
  recibidoEn: Date;
  tenantId: Types.ObjectId | null;
  paymentId: Types.ObjectId | null;
  procesadoEn: Date | null;
  resultado: ResultadoEvento | null;
}
export interface IPaymentEventDocument extends IPaymentEvent, Document {}

// DTOs

export interface CrearPagoPendienteDTO {
  planId: string;
  planVersion: number;
  periodo: PeriodoCobro;
  /** Del plan (HU-BILL-01); nunca del cliente. String COP con IVA incluido. */
  precioTotalCop: string;
  aceptaciones: IAceptaciones;
  /** Copia del perfil fiscal vigente al crear el intento (HU-BILL-02). */
  datosFiscales?: IDatosFiscales;
  expiraEn: Date;
  intentadoPor: string;
}

export interface ContextoTransicion {
  origen: OrigenTransicion;
  providerTransactionId?: string;
  metodo?: string;
  detalleProveedor?: string;
}

export type ResultadoTransicion = 'aplicada' | 'sin_cambio' | 'rechazada';

export type DestinoTransicion = EstadoPagoTerminal;

export interface RegistrarEventoDTO {
  claveIdempotencia: string;
  evento: string;
  transaccionId: string | null;
  estadoReportado: string | null;
  reference: string | null;
  amountInCents: number | null;
  currency: string | null;
  entorno: 'test' | 'prod' | null;
}

export type RegistrarEventoResult =
  | { nuevo: true; eventoId: string }
  | { nuevo: false; eventoId: string | null; procesado: boolean; resultado: ResultadoEvento | null };

export interface ResultadoProcesoEvento {
  tenantId: string | null;
  paymentId: string | null;
  resultado: ResultadoEvento;
}

export interface IPaymentResponse {
  _id: string;
  reference: string;
  estado: EstadoPago;
  amountInCents: number;
  currency: 'COP';
  planId: string;
  planVersion: number;
  periodo: PeriodoCobro;
  precio: { totalCop: string; baseCop: string; ivaCop: string; ivaPct: string };
  metodo: string | null;
  expiraEn: string;
  finalizadoEn: string | null;
  createdAt: string;
}

export interface ITransicionResult {
  resultado: ResultadoTransicion;
  pago: IPaymentResponse;
}

export interface ISubscriptionResponse {
  estado: EstadoSuscripcion;
  planId: string | null;
  planVersion: number | null;
  periodo: PeriodoCobro | null;
  vigenciaDesde: string | null;
  vigenciaHasta: string | null;
  origen: OrigenSuscripcion | null;
  ultimoPagoId: string | null;
  renovacionAutomatica: boolean;
}

/** HT-PAY-02: lo único que viaja en el job: el evento ya autenticado (sin signature, sin body). */
export interface WompiEventJobData {
  claveIdempotencia: string;
  evento: EventoProveedor;
}

export type ResultadoAplicacion = Extract<
  ResultadoEvento,
  'aplicado' | 'sin_cambio' | 'rechazado_transicion' | 'monto_no_coincide' | 'requiere_revision' | 'error'
>;

export interface AplicarTransaccionResult {
  resultado: ResultadoAplicacion;
  /** Estado final del payment tras aplicar. */
  estadoPago: EstadoPago;
}

// ─── HU-BILL-02: /api/billing/* ─────────────────────────────────────────────────────

export interface IAceptacionesDTO {
  tokenAceptacionWompi: string;
  tokenDatosPersonalesWompi: string;
  versionTerminosSofi: string;
  versionPoliticaDatos: string;
}

export interface CrearIntentoDTO {
  planId: string;
  periodo: PeriodoCobro;
  aceptaciones: IAceptacionesDTO;
}

export type GuardarPerfilFiscalDTO = IDatosFiscales;

export interface IPerfilFiscalResponse extends IDatosFiscales {
  actualizadoEn: string | null;
}

export interface IPerfilFiscalEstado {
  perfil: IPerfilFiscalResponse;
  completo: boolean;
}

export interface IPrecioCatalogo {
  totalCop: string;
  baseCop: string;
  ivaCop: string;
  equivalenteMensualCop: string;
}

/** Plan visible para el tenant: lista blanca, sin datos de costeo (HU-SAAS-02). */
export interface IPlanCatalogo {
  id: string;
  nombre: string;
  descripcion: string | null;
  limites: { usuarios: number; mensajesMes: number; leads: number; campanasMes: number };
  precios: Partial<Record<PeriodoCobro, IPrecioCatalogo>>;
}

export interface IIntentoEstado {
  reference: string;
  estado: EstadoPago;
  periodo: PeriodoCobro;
  plan: { id: string; nombre: string };
  totalCop: string;
  finalizadoEn: string | null;
}

export interface IDocumentoLegal {
  tipo: 'terminos' | 'privacidad' | 'tratamiento';
  titulo: string;
  url: string;
  version: string;
}

export interface ITerminos {
  wompi: TokensAceptacion;
  sofiapp: IDocumentoLegal[];
}

export interface ISuscripcionTenantResponse extends ISubscriptionResponse {
  planNombre: string | null;
}

export interface IPagoHistorial {
  reference: string;
  estado: EstadoPago;
  periodo: PeriodoCobro;
  plan: { id: string; nombre: string };
  totalCop: string;
  metodo: string | null;
  createdAt: string;
  finalizadoEn: string | null;
}

export interface IPagosPaginados {
  data: IPagoHistorial[];
  page: number;
  limit: number;
  total: number;
}
