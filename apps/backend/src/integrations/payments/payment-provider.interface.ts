import type { EstadoPago } from '@sofiapp/shared';

// Puerto de la pasarela de pagos (HT-PAY-01). Independiente de Mongo y del tenant: ninguna
// operación recibe el identificador del tenant; opera solo sobre referencia, monto e ids del proveedor.

export interface CrearIntentoParams {
  reference: string;
  amountInCents: number;
  expiraEn: Date;
  /** Sobrescribe la URL de retorno configurada (HU-BILL-02: lleva `?ref=`). */
  redirectUrl?: string;
}

export interface DatosCheckout {
  publicKey: string;
  currency: 'COP';
  amountInCents: number;
  reference: string;
  /** ISO 8601 UTC; el MISMO string que se firmó. */
  expirationTime: string;
  /** SHA256 hexadecimal. */
  signatureIntegrity: string;
  redirectUrl: string;
}

export interface TokensAceptacion {
  aceptacion: { token: string; urlTerminos: string };
  datosPersonales: { token: string; urlPolitica: string };
}

export interface TransaccionProveedor {
  id: string;
  reference: string;
  /** `null` = estado desconocido para SofiApp. */
  estado: EstadoPago | null;
  /** El estado de Wompi, tal cual. */
  estadoProveedor: string;
  amountInCents: number;
  currency: string;
  metodo: string | null;
  detalle: string | null;
}

export interface EventoProveedor {
  evento: string;
  transaccionId: string;
  estado: EstadoPago | null;
  estadoProveedor: string;
  reference: string;
  amountInCents: number;
  currency: string;
  entorno: 'test' | 'prod';
  timestamp: number;
}

export type ResultadoVerificacion = { valido: true; evento: EventoProveedor } | { valido: false };

// ─── HU-BILL-04: payment sources (ADR 0026) ──────────────────────────────────────────

export const PAYMENT_SOURCE_STATUSES = ['AVAILABLE', 'PENDING', 'DECLINED', 'ERROR', 'VOIDED'] as const;
export type PaymentSourceStatus = (typeof PAYMENT_SOURCE_STATUSES)[number];

/** Wompi's acceptance tokens (`GET /merchants/info`), required to create a payment source. */
export interface PaymentSourceAcceptance {
  acceptanceToken: string;
  personalDataAuthToken: string;
}

export interface ProviderPaymentSourceCard {
  /** Only to derive the brand; never persisted. */
  bin: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  /** Only if Wompi ever sends it (not documented). */
  brand: string | null;
}

export interface ProviderPaymentSource {
  /** Wompi returns a number; kept as a string. */
  id: string;
  /** `null` = status unknown to SofiApp. */
  status: PaymentSourceStatus | null;
  providerStatus: string;
  card: ProviderPaymentSourceCard | null;
}

export interface ChargePaymentSourceParams {
  paymentSourceId: string;
  reference: string;
  amountInCents: number;
  currency: 'COP';
  customerEmail: string;
  recurrent: boolean;
}

export interface IPaymentProvider {
  readonly nombre: 'wompi' | 'stub';
  crearIntento(params: CrearIntentoParams): Promise<DatosCheckout>;
  obtenerTokensAceptacion(): Promise<TokensAceptacion>;
  /** `AppError` 404 si no existe. */
  consultarTransaccion(id: string): Promise<TransaccionProveedor>;
  buscarPorReferencia(reference: string): Promise<TransaccionProveedor | null>;
  /** Síncrona y pura: no hace red. */
  verificarEvento(body: unknown, checksumCabecera?: string): ResultadoVerificacion;
  /** POST, never retried. */
  createPaymentSource(
    token: string,
    customerEmail: string,
    acceptance: PaymentSourceAcceptance,
  ): Promise<ProviderPaymentSource>;
  /** GET, retried like the other reads. */
  getPaymentSource(id: string): Promise<ProviderPaymentSource>;
  /** POST, never retried. Returns the transaction as Wompi created it (usually PENDING). */
  chargePaymentSource(params: ChargePaymentSourceParams): Promise<TransaccionProveedor>;
}
