import type { ClientSession, Document, Types } from 'mongoose';
import type {
  EstadoPago,
  EstadoPagoTerminal,
  EstadoSuscripcion,
  OrigenSuscripcion,
  PeriodoCobro,
} from '@sofiapp/shared';
import type { IInvoiceSummary } from '../invoicing/invoice.types.js';
import type { EstadoTenant, IFiscalProfile, IPlanAssignment } from '../tenant/tenant.types.js';
import type {
  EventoProveedor,
  IPaymentProvider,
} from '../../integrations/payments/payment-provider.interface.js';

/**
 * Payment gateway domain (HT-PAY-04, ADR 0021/0022). The tenant endpoints (`/api/billing/*`) belong
 * to HU-BILL-02; the webhook belongs to HT-PAY-02.
 */

/** Fiscal profile frozen on the payment (without `updatedAt`). */
export type IFiscalData = Omit<IFiscalProfile, 'updatedAt'>;

export interface IAceptaciones {
  /** Legacy: only payments created before HU-BILL-08 carry the Wompi tokens (ADR 0024 §6). */
  tokenAceptacionWompi?: string;
  /** Legacy, see above. */
  tokenDatosPersonalesWompi?: string;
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
  /** Automatic-renewal switch (HU-BILL-04): only on with an active payment method. */
  renovacionAutomatica: boolean;
  /** HU-BILL-04: why the renewal could not be charged; null when there is nothing to report. */
  renewalIssue?: IRenewalIssue | null;
  /** Superadmin userId for manual activations; null for payment activations. */
  activatedBy: Types.ObjectId | null;
  activatedAt: Date | null;
  /** Superadmin of the last «Cambiar plan» (ADR 0024 §4); null when the plan never changed. */
  planChangedBy: Types.ObjectId | null;
  planChangedAt: Date | null;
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
  /** Absent on renewal payments: they rely on the card's acceptance (ADR 0026). */
  aceptaciones?: IAceptaciones;
  /** HU-BILL-04. Absent on payments created before it: read as `checkout`. */
  origin?: PaymentOrigin;
  /** Renewal only: the `vigenciaHasta` the charge renews (cycle key, ADR 0026 §7). */
  renewalFor?: Date | null;
  renewalAttempt?: RenewalAttempt | null;
  paymentMethodId?: Types.ObjectId | null;
  /** Fiscal snapshot for the DIAN invoice (HU-BILL-02). Absent only on earlier payments. */
  fiscalData?: IFiscalData;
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

interface PendingPaymentCommon {
  planId: string;
  planVersion: number;
  periodo: PeriodoCobro;
  /** Del plan (HU-BILL-01); nunca del cliente. String COP con IVA incluido. */
  precioTotalCop: string;
  /** Copy of the fiscal profile in force when the attempt is created (HU-BILL-02). */
  fiscalData?: IFiscalData;
  expiraEn: Date;
  intentadoPor: string;
}

export interface CheckoutPendingPaymentDTO extends PendingPaymentCommon {
  origin?: 'checkout';
  aceptaciones: IAceptaciones;
}

/** HU-BILL-04: renewal charge, without acceptances (the card's ones apply). */
export interface RenewalPendingPaymentDTO extends PendingPaymentCommon {
  origin: 'renewal';
  renewalFor: Date;
  renewalAttempt: RenewalAttempt;
  paymentMethodId: string;
}

export type CrearPagoPendienteDTO = CheckoutPendingPaymentDTO | RenewalPendingPaymentDTO;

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
  /** HU-BILL-04; earlier payments come out as `checkout`. */
  origin: PaymentOrigin;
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

/** What the client accepted. Mapped to the persisted `IAceptaciones` at the service boundary. */
export interface IAcceptancesDTO {
  sofiTermsVersion: string;
  dataPolicyVersion: string;
}

export interface CreateAttemptDTO {
  planId: string;
  period: PeriodoCobro;
  acceptances: IAcceptancesDTO;
}

export type SaveFiscalProfileDTO = IFiscalData;

export interface IFiscalProfileResponse extends IFiscalData {
  updatedAt: string | null;
}

export interface IFiscalProfileState {
  profile: IFiscalProfileResponse;
  complete: boolean;
}

export interface ICatalogPrice {
  totalCop: string;
  baseCop: string;
  vatCop: string;
  monthlyEquivalentCop: string;
  /** Savings vs paying monthly, whole percent (ADR 0024 §3); null when none. */
  savingsPct: number | null;
}

/** Plan visible to the tenant: allow-list of fields, no costing data (HU-SAAS-02). */
export interface ICatalogPlan {
  id: string;
  name: string;
  description: string | null;
  limits: {
    users: number;
    admins: number;
    messagesPerMonth: number;
    leads: number;
    campaignsPerMonth: number;
  };
  /** Number of allowed base profiles. Never the list. */
  profileCount: number;
  prices: Partial<Record<PeriodoCobro, ICatalogPrice>>;
  tier: number | null;
  featured: boolean;
}

export interface IAttemptStatus {
  reference: string;
  status: EstadoPago;
  period: PeriodoCobro;
  plan: { id: string; name: string };
  totalCop: string;
  finishedAt: string | null;
  /** D5: payment APROBADO + tenant suspended -> contact note. */
  pendingReactivation: boolean;
}

export interface ILegalDocument {
  type: 'terms' | 'privacy' | 'data-policy';
  title: string;
  url: string;
  version: string;
}

export interface ITerms {
  sofiapp: ILegalDocument[];
}

export interface ITenantSubscriptionResponse extends ISubscriptionResponse {
  planName: string | null;
  /** D5: tenant suspended + subscription active from a payment -> contact note. */
  pendingReactivation: boolean;
  /** HU-BILL-08: card data of the contracted plan (same allow-list as the catalog); null without plan. */
  plan: ICatalogPlan | null;
  /** Whole days left (ceil) while `activa`; 0 if `activa` and already past; null otherwise. */
  daysRemaining: number | null;
  /** HU-BILL-04: the switch (`renovacionAutomatica`); false without a subscription document. */
  autoRenew: boolean;
  renewal: IRenewalStatus;
}

export interface IPaymentHistoryItem {
  reference: string;
  status: EstadoPago;
  period: PeriodoCobro;
  plan: { id: string; name: string };
  totalCop: string;
  method: string | null;
  createdAt: string;
  finishedAt: string | null;
  /** HU-BILL-04: `renewal` for automatic charges. */
  origin: PaymentOrigin;
  /** HU-BILL-07: invoice of this payment, or null (no invoice yet / pre-invoicing payment). */
  invoice: IInvoiceSummary | null;
}

export interface IPaginatedPayments {
  data: IPaymentHistoryItem[];
  page: number;
  limit: number;
  total: number;
}

// ─── HU-BILL-03: activation ─────────────────────────────────────────────────────────

/** Snapshot of the current subscription that the validity rule needs. */
export interface IValiditySnapshot {
  estado: EstadoSuscripcion;
  vigenciaDesde: Date | null;
  vigenciaHasta: Date | null;
}

export interface IValidity {
  vigenciaDesde: Date;
  vigenciaHasta: Date;
}

export type ActivationOutcome = 'activated' | 'already_applied';

export interface IAdminSubscriptionResponse extends ISubscriptionResponse {
  activatedBy: string | null;
  activatedAt: string | null;
  planChangedBy: string | null;
  planChangedAt: string | null;
}

/** Input of the manual-activation core; `assignment` is built OUTSIDE the transaction. */
export interface IManualActivationInput {
  planId: string;
  period: PeriodoCobro;
  actorId: string;
  assignment: IPlanAssignment;
  now: Date;
}

export interface IActivationResult {
  outcome: ActivationOutcome;
  subscription: IAdminSubscriptionResponse;
  /** Tenant status after the activation ('suspendido' is never lifted, D5). */
  tenantStatus: EstadoTenant;
}

export interface ActivationOptions {
  session: ClientSession;
  /** Built OUTSIDE the transaction by the caller (TRM and settings reads). */
  assignment: IPlanAssignment;
  /** Injectable for tests. */
  now?: Date;
}

/** The ONLY shape the cross-tenant reconciliation reads return (multi-tenancy.md §5). */
export interface IReconcileCandidate {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
}

export type PendingReconcileOutcome =
  | 'applied' // a provider transaction moved the payment (APROBADO/RECHAZADO/ERROR/ANULADO)
  | 'expired' // no transaction on Wompi and expiraEn passed → EXPIRADO
  | 'still_pending' // Wompi PENDING (PSE) or not expired yet
  | 'unchanged' // provider result that does not move it (amount mismatch, review, lost race)
  | 'skipped'; // no longer PENDIENTE when re-read (webhook/polling won)

export interface IPendingReconcileSummary {
  checked: number;
  applied: number;
  expired: number;
  stillPending: number;
  unchanged: number;
  skipped: number;
  failed: number;
}

export interface ILapsedSummary {
  checked: number;
  lapsed: number;
  failed: number;
}

export interface IReconcileSummary {
  pending: IPendingReconcileSummary;
  subscriptions: ILapsedSummary;
}

export interface ReconcileDeps {
  provider: IPaymentProvider;
  /** Sweep start: read ONCE, before any Wompi call. */
  now: Date;
  pendingAfterMinutes: number;
  batchSize: number;
}

// ─── HU-BILL-04: payment method, switch and automatic renewal (ADR 0026) ───────────

export const PAYMENT_ORIGINS = ['checkout', 'renewal'] as const;
export type PaymentOrigin = (typeof PAYMENT_ORIGINS)[number];
export const RENEWAL_ISSUE_CODES = ['price_missing', 'plan_inactive'] as const;
export type RenewalIssueCode = (typeof RENEWAL_ISSUE_CODES)[number];
export const PAYMENT_METHOD_STATUSES = ['active', 'removed'] as const;
export type PaymentMethodStatus = (typeof PAYMENT_METHOD_STATUSES)[number];
export const CARD_BRANDS = ['VISA', 'MASTERCARD'] as const;
export type CardBrand = (typeof CARD_BRANDS)[number];
export type RenewalAttempt = 1 | 2;

export interface IRenewalIssue {
  code: RenewalIssueCode;
  detectedAt: Date;
}

/** Evidence of the recurring-charge authorization and Wompi's acceptance tokens (ADR 0026 §3). */
export interface IPaymentMethodAcceptance {
  recurringVersion: string;
  acceptedAt: Date;
  ip: string;
  wompiAcceptanceToken: string;
  wompiPersonalDataAuthToken: string;
}

export interface IPaymentMethod {
  tenantId: Types.ObjectId;
  provider: 'wompi';
  type: 'CARD';
  providerPaymentSourceId: string;
  brand: CardBrand;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  status: PaymentMethodStatus;
  acceptance: IPaymentMethodAcceptance;
  createdBy: Types.ObjectId;
  removedAt: Date | null;
  removedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}
export interface IPaymentMethodDocument extends IPaymentMethod, Document {}

export interface SavePaymentMethodDTO {
  cardToken: string;
  recurringAuthorizationVersion: string;
}

export interface SetAutoRenewDTO {
  enabled: boolean;
}

export interface IPaymentMethodResponse {
  id: string;
  brand: CardBrand;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  createdAt: string;
}

export interface IPaymentMethodView {
  card: IPaymentMethodResponse | null;
  legal: {
    recurring: { url: string; version: string };
    /** Wompi's permalinks; null when Wompi does not answer. Never the tokens. */
    wompi: { termsUrl: string; personalDataUrl: string } | null;
  };
}

export interface IRenewalFailure {
  attempt: RenewalAttempt;
  failedAt: string;
  /** When the single retry will run; null when no retry is left. */
  retryAt: string | null;
}

export interface IRenewalStatus {
  nextChargeAt: string | null;
  /** ADR 0005: money as a string. Null when there is an issue or no charge is due. */
  nextChargeAmountCop: string | null;
  inProgress: boolean;
  lastFailure: IRenewalFailure | null;
  issue: RenewalIssueCode | null;
  cardExpiresBeforeNextCharge: boolean;
}

export type RenewalAction =
  | { kind: 'charge'; attempt: RenewalAttempt }
  | {
      kind:
        | 'not_due'
        | 'not_eligible'
        | 'in_progress'
        | 'already_paid'
        | 'retry_scheduled'
        | 'exhausted';
    };

/** The ONLY shape the cross-tenant renewal read returns (multi-tenancy.md §5, entry 10). */
export interface IRenewalCandidate {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
}

export interface RenewalChargeJobData {
  tenantId: string;
  subscriptionId: string;
  /** ISO date of the cycle (`vigenciaHasta` being renewed). */
  renewalFor: string;
  attempt: RenewalAttempt;
}

export type RenewalChargeOutcome =
  | 'charged'
  | 'charge_failed'
  | 'not_due'
  | 'suspended'
  | 'no_card'
  | 'issue'
  | 'no_fiscal_profile'
  | 'duplicate'
  | 'blocked_by_pending'
  | 'stale';

export interface IRenewalSweepSummary {
  checked: number;
  enqueued: number;
  skipped: number;
  failed: number;
}
