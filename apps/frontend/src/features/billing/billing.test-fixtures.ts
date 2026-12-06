import type {
  ICatalogPlan,
  IFiscalProfileState,
  IPaginatedPayments,
  IPaymentHistoryItem,
  IPaymentMethodView,
  IRenewalStatus,
  ISubscription,
  ITerms,
} from './types/index.js';

// Test data for the billing feature (HU-BILL-08). Not a test.

export const TERMS: ITerms = {
  sofiapp: [
    { type: 'terms', title: 'Términos', url: 'https://sofi.test/t', version: '2026-11' },
    { type: 'privacy', title: 'Privacidad', url: 'https://sofi.test/p', version: '2026-11' },
    { type: 'data-policy', title: 'Datos', url: 'https://sofi.test/d', version: '2026-11' },
  ],
};

const price = (total: number): ICatalogPlan['prices']['mensual'] => ({
  totalCop: `${total}.00`,
  baseCop: `${Math.round(total / 1.19)}.00`,
  vatCop: `${total - Math.round(total / 1.19)}.00`,
  monthlyEquivalentCop: `${total}.00`,
  savingsPct: null,
});

export function catalogPlan(id: string, tier: number | null, overrides: Partial<ICatalogPlan> = {}): ICatalogPlan {
  return {
    id,
    name: `Plan ${id}`,
    description: null,
    tier,
    featured: false,
    limits: { users: 3, admins: 1, messagesPerMonth: 1000, leads: 500, campaignsPerMonth: 2 },
    profileCount: 2,
    prices: { mensual: price(119000), trimestral: price(321300) },
    ...overrides,
  };
}

export const PLAN_1 = catalogPlan('p1', 1);
export const PLAN_2 = catalogPlan('p2', 2, { featured: true });
export const PLAN_3 = catalogPlan('p3', 3);
export const CATALOG: ICatalogPlan[] = [PLAN_1, PLAN_2, PLAN_3];

const DAY = 86_400_000;

export const EMPTY_RENEWAL: IRenewalStatus = {
  nextChargeAt: null,
  nextChargeAmountCop: null,
  inProgress: false,
  lastFailure: null,
  issue: null,
  cardExpiresBeforeNextCharge: false,
};

export function activeSubscription(overrides: Partial<ISubscription> = {}): ISubscription {
  return {
    estado: 'activa',
    planId: 'p2',
    planName: 'Plan p2',
    periodo: 'trimestral',
    vigenciaDesde: new Date(Date.now() - 10 * DAY).toISOString(),
    vigenciaHasta: new Date(Date.now() + 80 * DAY).toISOString(),
    origen: 'pago',
    pendingReactivation: false,
    plan: PLAN_2,
    daysRemaining: 80,
    autoRenew: false,
    renewal: EMPTY_RENEWAL,
    ...overrides,
  };
}

export const NO_PLAN: ISubscription = {
  estado: 'sin_plan',
  planId: null,
  planName: null,
  periodo: null,
  vigenciaDesde: null,
  vigenciaHasta: null,
  origen: null,
  pendingReactivation: false,
  plan: null,
  daysRemaining: null,
  autoRenew: false,
  renewal: EMPTY_RENEWAL,
};

export const COMPLETE_PROFILE: IFiscalProfileState = {
  complete: true,
  profile: {
    documentType: 'NIT',
    documentNumber: '800197268',
    checkDigit: '4',
    legalName: 'Empresa SAS',
    billingEmail: 'f@empresa.co',
    phone: '3001234567',
    address: 'Calle 1 # 2-3',
    state: 'Antioquia',
    city: 'Medellín',
    taxResponsibilities: ['R-99-PN'],
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
};

export const INCOMPLETE_PROFILE: IFiscalProfileState = {
  complete: false,
  profile: {
    documentType: 'NIT',
    documentNumber: '800197268',
    checkDigit: null,
    legalName: '',
    billingEmail: '',
    phone: '',
    address: '',
    state: '',
    city: '',
    taxResponsibilities: [],
    updatedAt: null,
  },
};

export const PAYMENTS: IPaginatedPayments = {
  page: 1,
  limit: 10,
  total: 1,
  data: [
    {
      reference: 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA',
      status: 'APROBADO',
      period: 'trimestral',
      plan: { id: 'p2', name: 'Plan p2' },
      totalCop: '321300.00',
      method: 'CARD',
      createdAt: '2026-11-20T15:00:00.000Z',
      finishedAt: '2026-11-20T15:01:00.000Z',
      invoice: { id: 'inv1', status: 'issued', number: 'FE-1001', issuedAt: '2026-11-21T10:00:00.000Z' },
      origin: 'checkout',
    },
  ],
};

const CHECKOUT_PAYMENT: IPaymentHistoryItem = {
  reference: 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA',
  status: 'APROBADO',
  period: 'trimestral',
  plan: { id: 'p2', name: 'Plan p2' },
  totalCop: '321300.00',
  method: 'CARD',
  createdAt: '2026-11-20T15:00:00.000Z',
  finishedAt: '2026-11-20T15:01:00.000Z',
  invoice: null,
  origin: 'checkout',
};

export const PAYMENTS_WITH_RENEWAL: IPaginatedPayments = {
  page: 1,
  limit: 10,
  total: 2,
  data: [{ ...CHECKOUT_PAYMENT, reference: 'SOFI-RENEWALRENEWALRENEWAL', origin: 'renewal' }, CHECKOUT_PAYMENT],
};

export const LEGAL = {
  recurring: { url: 'https://sofi.test/recurrente', version: '2026-12' },
  wompi: { termsUrl: 'https://wompi.test/terms', personalDataUrl: 'https://wompi.test/data' },
};

export const CARD_VIEW: IPaymentMethodView = {
  card: { id: 'pm1', brand: 'VISA', last4: '4242', expMonth: 12, expYear: 2030, createdAt: '2026-12-01T00:00:00.000Z' },
  legal: LEGAL,
};

export const NO_CARD_VIEW: IPaymentMethodView = { card: null, legal: LEGAL };
