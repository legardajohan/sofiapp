import type { PeriodoCobro, EstadoPago, EstadoSuscripcion } from '@sofiapp/shared';

export type { PeriodoCobro, EstadoPago, EstadoSuscripcion };

/**
 * Mirror of the backend `billing.types.ts` (HU-BILL-02). Money always travels as a string.
 * `PeriodoCobro`, `EstadoPago` and the subscription fields are legacy (HT-PAY-04) names, read as-is.
 */

export type FiscalDocumentType = 'NIT' | 'CC' | 'CE' | 'PP';
export type TaxResponsibility = 'O-13' | 'O-15' | 'O-23' | 'O-47' | 'R-99-PN';

export interface ICatalogPrice {
  totalCop: string;
  baseCop: string;
  vatCop: string;
  monthlyEquivalentCop: string;
  /** Savings % vs paying monthly, computed by the backend. Null for monthly or no savings. */
  savingsPct: number | null;
}

export interface ICatalogPlan {
  id: string;
  name: string;
  description: string | null;
  tier: number | null;
  featured: boolean;
  limits: { users: number; admins: number; messagesPerMonth: number; leads: number; campaignsPerMonth: number };
  /** Number of allowed base profiles (never the list). */
  profileCount: number;
  prices: Partial<Record<PeriodoCobro, ICatalogPrice>>;
}

export type PaymentOrigin = 'checkout' | 'renewal';
export type CardBrand = 'VISA' | 'MASTERCARD';
export type RenewalIssueCode = 'price_missing' | 'plan_inactive';

/** HU-BILL-04 mirror: the last failed automatic charge. */
export interface IRenewalFailure {
  attempt: 1 | 2;
  failedAt: string;
  /** When the single retry runs; null when no retry is left. */
  retryAt: string | null;
}

export interface IRenewalStatus {
  nextChargeAt: string | null;
  /** ADR 0005: money as a string. */
  nextChargeAmountCop: string | null;
  inProgress: boolean;
  lastFailure: IRenewalFailure | null;
  issue: RenewalIssueCode | null;
  cardExpiresBeforeNextCharge: boolean;
}

export interface ISavedCard {
  id: string;
  brand: CardBrand;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  createdAt: string;
}

export interface IPaymentMethodView {
  card: ISavedCard | null;
  legal: {
    recurring: { url: string; version: string };
    wompi: { termsUrl: string; personalDataUrl: string } | null;
  };
}

export interface SavePaymentMethodPayload {
  cardToken: string;
  recurringAuthorizationVersion: string;
}

export interface ISubscription {
  estado: EstadoSuscripcion;
  planId: string | null;
  planName: string | null;
  periodo: PeriodoCobro | null;
  vigenciaDesde: string | null;
  vigenciaHasta: string | null;
  origen: 'pago' | 'manual' | null;
  /** D5: tenant suspended + payment-origin active subscription -> contact note. */
  pendingReactivation: boolean;
  /** Card data of the contracted plan (same shape as the catalog); null without plan. */
  plan: ICatalogPlan | null;
  /** Whole days left while `activa`; 0 when already past; null otherwise. */
  daysRemaining: number | null;
  /** HU-BILL-04: automatic renewal switch. */
  autoRenew: boolean;
  renewal: IRenewalStatus;
}

export interface IFiscalProfile {
  documentType: FiscalDocumentType;
  documentNumber: string;
  checkDigit: string | null;
  legalName: string;
  billingEmail: string;
  phone: string;
  address: string;
  state: string;
  city: string;
  taxResponsibilities: TaxResponsibility[];
  updatedAt: string | null;
}

export type FiscalProfileForm = Omit<IFiscalProfile, 'updatedAt'>;

export interface IFiscalProfileState {
  profile: IFiscalProfile;
  complete: boolean;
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

/** What the client accepted: only SofiApp's two documents (ADR 0024 §6). */
export interface IAcceptancesPayload {
  sofiTermsVersion: string;
  dataPolicyVersion: string;
}

export interface CreateAttemptPayload {
  planId: string;
  period: PeriodoCobro;
  acceptances: IAcceptancesPayload;
}

export interface ICheckoutData {
  publicKey: string;
  currency: 'COP';
  amountInCents: number;
  reference: string;
  expirationTime: string;
  signatureIntegrity: string;
  redirectUrl: string;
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

export type InvoiceStatus = 'pending_issue' | 'issued';

/** HU-BILL-07: invoice of a payment (no CUFE, no storage keys). */
export interface IInvoiceSummary {
  id: string;
  status: InvoiceStatus;
  number: string | null;
  issuedAt: string | null;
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
  invoice: IInvoiceSummary | null;
  origin: PaymentOrigin;
}

export interface IPaginatedPayments {
  data: IPaymentHistoryItem[];
  page: number;
  limit: number;
  total: number;
}
