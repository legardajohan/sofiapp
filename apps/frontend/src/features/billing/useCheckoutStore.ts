import { create } from 'zustand';
import type { PeriodoCobro } from './types/index.js';

/**
 * Checkout UI state, in memory only. Fiscal data does NOT live here or in `localStorage`: it belongs
 * to the form and to the server.
 */
export interface Acceptances {
  /** SofiApp Terms and Conditions. */
  terms: boolean;
  /** SofiApp Privacy and Data Processing policies (Ley 1581). */
  policy: boolean;
  /** Wompi Terms and Conditions. */
  wompiTerms: boolean;
  /** Wompi personal data authorization. */
  wompiData: boolean;
}

const NOT_ACCEPTED: Acceptances = { terms: false, policy: false, wompiTerms: false, wompiData: false };

interface CheckoutState {
  planId: string | null;
  period: PeriodoCobro | null;
  acceptances: Acceptances;
  selectPlan: (planId: string) => void;
  selectPeriod: (period: PeriodoCobro) => void;
  accept: (key: keyof Acceptances, value: boolean) => void;
  /** The terms changed (409): they must be accepted again. */
  resetAcceptances: () => void;
  reset: () => void;
}

export const useCheckoutStore = create<CheckoutState>((set) => ({
  planId: null,
  period: null,
  acceptances: NOT_ACCEPTED,
  selectPlan: (planId) => set({ planId }),
  selectPeriod: (period) => set({ period }),
  accept: (key, value) => set((s) => ({ acceptances: { ...s.acceptances, [key]: value } })),
  resetAcceptances: () => set({ acceptances: NOT_ACCEPTED }),
  reset: () => set({ planId: null, period: null, acceptances: NOT_ACCEPTED }),
}));

export const allAccepted = (a: Acceptances): boolean => a.terms && a.policy && a.wompiTerms && a.wompiData;
