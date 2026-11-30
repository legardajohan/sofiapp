import { create } from 'zustand';
import type { PlanPeriodSelection } from '@/components/billing';

/**
 * Checkout UI state, in memory only: the purchase modal and the two SofiApp acceptances. Fiscal data
 * does NOT live here or in `localStorage`: it belongs to the form and to the server.
 */
export interface Acceptances {
  /** SofiApp Terms and Conditions. */
  terms: boolean;
  /** SofiApp Privacy and Data Processing policies (Ley 1581). */
  policy: boolean;
}

export type PurchaseStep = 'plan' | 'fiscal' | 'review';
/** `purchase` = the three-step flow; `edit-fiscal` = only the billing data step. */
export type PurchaseIntent = 'purchase' | 'edit-fiscal';

const NOT_ACCEPTED: Acceptances = { terms: false, policy: false };

interface CheckoutState {
  open: boolean;
  intent: PurchaseIntent;
  step: PurchaseStep;
  selection: PlanPeriodSelection | null;
  acceptances: Acceptances;
  /** Opens the flow at the plan step, optionally with a plan and period already chosen. */
  openPurchase: (selection?: PlanPeriodSelection | null) => void;
  openFiscalEdit: () => void;
  goTo: (step: PurchaseStep) => void;
  select: (selection: PlanPeriodSelection | null) => void;
  accept: (key: keyof Acceptances, value: boolean) => void;
  /** The terms changed (409): they must be accepted again. */
  resetAcceptances: () => void;
  /** Closes the modal and resets everything. */
  close: () => void;
}

const CLOSED = {
  open: false,
  intent: 'purchase' as PurchaseIntent,
  step: 'plan' as PurchaseStep,
  selection: null,
  acceptances: NOT_ACCEPTED,
};

export const useCheckoutStore = create<CheckoutState>((set) => ({
  ...CLOSED,
  openPurchase: (selection = null) => set({ ...CLOSED, open: true, intent: 'purchase', step: 'plan', selection }),
  openFiscalEdit: () => set({ ...CLOSED, open: true, intent: 'edit-fiscal', step: 'fiscal' }),
  goTo: (step) => set({ step }),
  select: (selection) => set({ selection }),
  accept: (key, value) => set((s) => ({ acceptances: { ...s.acceptances, [key]: value } })),
  resetAcceptances: () => set({ acceptances: NOT_ACCEPTED }),
  close: () => set({ ...CLOSED }),
}));

export const allAccepted = (a: Acceptances): boolean => a.terms && a.policy;
