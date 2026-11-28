import { apiClient } from '../../api/apiClient.js';
import type {
  CreateAttemptPayload,
  FiscalProfileForm,
  IAttemptStatus,
  ICatalogPlan,
  ICheckoutData,
  IFiscalProfileState,
  IPaginatedPayments,
  ISubscription,
  ITerms,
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
