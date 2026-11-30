import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { motivo } from '@/features/leads/lib/errors';
import {
  createAttempt,
  fetchAttemptStatus,
  fetchFiscalProfile,
  fetchPayments,
  fetchPlans,
  fetchSubscription,
  fetchTerms,
  updateFiscalProfile,
} from '../api.js';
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
} from '../types/index.js';

export const BILLING_KEYS = {
  subscription: ['billing', 'subscription'],
  plans: ['billing', 'plans'],
  profile: ['billing', 'fiscal-profile'],
  terms: ['billing', 'terms'],
  attempt: (ref: string) => ['billing', 'attempt', ref],
  payments: (page: number) => ['billing', 'payments', page],
} as const;

/** States a payment never leaves (polling stops). */
const TERMINAL_STATES: ReadonlySet<string> = new Set(['APROBADO', 'RECHAZADO', 'ANULADO', 'ERROR', 'EXPIRADO']);

export const FAST_POLL_MS = 3_000;
export const SLOW_POLL_MS = 15_000;
/** After 2 minutes polling stops being aggressive and the page says we keep verifying. */
export const SLOW_THRESHOLD_MS = 120_000;

export function useSubscription(options: { enabled?: boolean } = {}): UseQueryResult<ISubscription> {
  return useQuery({
    queryKey: BILLING_KEYS.subscription,
    queryFn: fetchSubscription,
    staleTime: 30_000,
    enabled: options.enabled ?? true,
  });
}

export function usePayablePlans(): UseQueryResult<ICatalogPlan[]> {
  return useQuery({ queryKey: BILLING_KEYS.plans, queryFn: fetchPlans, staleTime: 60_000 });
}

export function useFiscalProfile(): UseQueryResult<IFiscalProfileState> {
  return useQuery({ queryKey: BILLING_KEYS.profile, queryFn: fetchFiscalProfile });
}

export function useSaveFiscalProfile(): UseMutationResult<IFiscalProfileState, unknown, FiscalProfileForm> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateFiscalProfile,
    onSuccess: (state) => {
      qc.setQueryData(BILLING_KEYS.profile, state);
      toast.success('Datos de facturación guardados');
    },
    onError: (error) => toast.error(motivo(error, 'No se pudieron guardar los datos de facturación.')),
  });
}

export function useTerms(): UseQueryResult<ITerms> {
  // Only SofiApp's own document versions: no rotating tokens any more (ADR 0024 §6).
  return useQuery({ queryKey: BILLING_KEYS.terms, queryFn: fetchTerms, staleTime: 5 * 60_000 });
}

export function useCreateAttempt(): UseMutationResult<ICheckoutData, unknown, CreateAttemptPayload> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createAttempt,
    onError: (error) => {
      toast.error(motivo(error, 'No pudimos iniciar el pago. Intenta de nuevo.'));
      // A 409 for outdated terms requires fetching them again.
      void qc.invalidateQueries({ queryKey: BILLING_KEYS.terms });
    },
  });
}

/**
 * Real payment status. Polls every 3 s while pending and every 15 s after 2 minutes; stops on any
 * terminal state. `startedAt` is the instant the page was opened.
 */
export function useAttemptStatus(reference: string | null, startedAt: number): UseQueryResult<IAttemptStatus> {
  return useQuery({
    queryKey: BILLING_KEYS.attempt(reference ?? ''),
    queryFn: () => fetchAttemptStatus(reference ?? ''),
    enabled: !!reference,
    retry: 1,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && TERMINAL_STATES.has(status)) return false;
      return Date.now() - startedAt > SLOW_THRESHOLD_MS ? SLOW_POLL_MS : FAST_POLL_MS;
    },
  });
}

export function usePayments(page: number): UseQueryResult<IPaginatedPayments> {
  return useQuery({
    queryKey: BILLING_KEYS.payments(page),
    queryFn: () => fetchPayments(page, 10),
    placeholderData: (prev) => prev,
  });
}
