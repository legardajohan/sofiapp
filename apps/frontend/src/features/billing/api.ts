import { apiClient } from '../../api/apiClient.js';
import type {
  CreateAttemptPayload,
  FiscalProfileForm,
  IAttemptStatus,
  ICatalogPlan,
  ICheckoutData,
  IFiscalProfileState,
  IPaginatedPayments,
  IPaymentMethodView,
  ISavedCard,
  ISubscription,
  ITerms,
  SavePaymentMethodPayload,
} from './types/index.js';

// Paths WITHOUT the `/api` prefix: the apiClient `baseURL` provides it. Only the principal user
// uses these; the backend enforces it (`requirePrincipal`).

export async function fetchSubscription(): Promise<ISubscription> {
  return (await apiClient.get<ISubscription>('/billing/subscription')).data;
}

export async function fetchPlans(): Promise<ICatalogPlan[]> {
  return (await apiClient.get<ICatalogPlan[]>('/billing/plans')).data;
}

export async function fetchFiscalProfile(): Promise<IFiscalProfileState> {
  return (await apiClient.get<IFiscalProfileState>('/billing/fiscal-profile')).data;
}

export async function updateFiscalProfile(payload: FiscalProfileForm): Promise<IFiscalProfileState> {
  return (await apiClient.put<IFiscalProfileState>('/billing/fiscal-profile', payload)).data;
}

export async function fetchTerms(): Promise<ITerms> {
  return (await apiClient.get<ITerms>('/billing/terms')).data;
}

export async function createAttempt(payload: CreateAttemptPayload): Promise<ICheckoutData> {
  return (await apiClient.post<ICheckoutData>('/billing/attempts', payload)).data;
}

export async function fetchAttemptStatus(reference: string): Promise<IAttemptStatus> {
  return (await apiClient.get<IAttemptStatus>(`/billing/attempts/${encodeURIComponent(reference)}`)).data;
}

export async function fetchPayments(page: number, limit: number): Promise<IPaginatedPayments> {
  return (await apiClient.get<IPaginatedPayments>('/billing/payments', { params: { page, limit } })).data;
}

/** The backend may poll Wompi up to 10 s: more than the apiClient default (10 s). */
export const SAVE_CARD_TIMEOUT_MS = 30_000;

export async function fetchPaymentMethod(): Promise<IPaymentMethodView> {
  return (await apiClient.get<IPaymentMethodView>('/billing/payment-method')).data;
}

export async function savePaymentMethod(payload: SavePaymentMethodPayload): Promise<ISavedCard> {
  return (await apiClient.post<ISavedCard>('/billing/payment-method', payload, { timeout: SAVE_CARD_TIMEOUT_MS }))
    .data;
}

export async function removePaymentMethod(): Promise<void> {
  await apiClient.delete('/billing/payment-method');
}

export async function setAutoRenew(enabled: boolean): Promise<ISubscription> {
  return (await apiClient.patch<ISubscription>('/billing/subscription/auto-renew', { enabled })).data;
}
