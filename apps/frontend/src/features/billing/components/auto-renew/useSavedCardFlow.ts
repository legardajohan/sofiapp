import { useCallback, useState } from 'react';
import axios from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { motivo } from '@/features/leads/lib/errors';
import { BILLING_KEYS, useSavePaymentMethod } from '../../hooks/useBilling.js';
import { RECURRING_VERSION_CHANGED_PREFIX } from '../../lib/auto-renew.js';
import { tokenizeCard } from '../../lib/wompi-tokenize.js';
import type { IPaymentMethodView } from '../../types/index.js';

export type FlowStep = 'idle' | 'consent' | 'widget' | 'saving' | 'error';
export type FlowMode = 'add' | 'change';

const VERSION_CHANGED_TEXT = 'La autorización de cobro recurrente cambió; revísala y acéptala de nuevo';
const TIMEOUT_TEXT = 'No sabemos si se guardó tu tarjeta. Revisa en unos segundos';
const GENERIC_TEXT = 'No pudimos guardar tu tarjeta. Intenta de nuevo.';

/** `VITE_WOMPI_PUBLIC_KEY`, read on every call. Empty when not configured. */
export function getWompiPublicKey(): string {
  return (import.meta.env.VITE_WOMPI_PUBLIC_KEY ?? '').trim();
}

function isTimeout(error: unknown): boolean {
  return axios.isAxiosError(error) && (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT');
}

function isVersionConflict(error: unknown): boolean {
  if (!axios.isAxiosError(error) || error.response?.status !== 409) return false;
  const message: unknown = error.response.data?.message;
  return typeof message === 'string' && message.startsWith(RECURRING_VERSION_CHANGED_PREFIX);
}

export interface SavedCardFlow {
  step: FlowStep;
  mode: FlowMode;
  accepted: boolean;
  message: string | null;
  start: (mode: FlowMode) => void;
  setAccepted: (value: boolean) => void;
  /** Back to the consent step (after an error). */
  retry: () => void;
  close: () => void;
  proceed: () => Promise<void>;
}

/**
 * Local state of the add/change-card dialog and the Widget -> POST orchestration. The single-use
 * token lives only in local variables of `proceed`: it never goes to state, cache or storage, and a
 * failure always sends the person back through the Widget (the token is never resent).
 */
export function useSavedCardFlow(view: IPaymentMethodView | undefined): SavedCardFlow {
  const qc = useQueryClient();
  const save = useSavePaymentMethod();
  const [step, setStep] = useState<FlowStep>('idle');
  const [mode, setMode] = useState<FlowMode>('add');
  const [accepted, setAccepted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const start = useCallback((next: FlowMode) => {
    setMode(next);
    setAccepted(false);
    setMessage(null);
    setStep('consent');
  }, []);

  const close = useCallback(() => {
    setStep('idle');
    setMessage(null);
  }, []);

  const retry = useCallback(() => {
    setMessage(null);
    setStep('consent');
  }, []);

  const fail = useCallback((text: string) => {
    setMessage(text);
    setStep('error');
  }, []);

  const proceed = useCallback(async (): Promise<void> => {
    const publicKey = getWompiPublicKey();
    if (!accepted || !view?.legal.wompi || !publicKey) return;
    const version = view.legal.recurring.version;
    setStep('widget');
    let result: Awaited<ReturnType<typeof tokenizeCard>>;
    try {
      result = await tokenizeCard(publicKey);
    } catch {
      fail('No pudimos abrir Wompi. Intenta de nuevo.');
      return;
    }
    if (result.status === 'closed') {
      setStep('consent');
      return;
    }
    setStep('saving');
    try {
      await save.mutateAsync({ cardToken: result.token, recurringAuthorizationVersion: version });
      setStep('idle');
    } catch (error) {
      if (isVersionConflict(error)) {
        void qc.invalidateQueries({ queryKey: BILLING_KEYS.paymentMethod });
        setAccepted(false);
        fail(VERSION_CHANGED_TEXT);
      } else if (isTimeout(error)) {
        void qc.invalidateQueries({ queryKey: BILLING_KEYS.paymentMethod });
        fail(TIMEOUT_TEXT);
      } else {
        fail(motivo(error, GENERIC_TEXT));
      }
    } finally {
      // Drop `variables` (the token) from the MutationCache.
      save.reset();
    }
  }, [accepted, fail, qc, save, view]);

  return { step, mode, accepted, message, start, setAccepted, retry, close, proceed };
}
