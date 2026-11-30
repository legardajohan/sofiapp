import { Loader2, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { motivo } from '@/features/leads/lib/errors';
import {
  useCreateAttempt,
  useFiscalProfile,
  usePayablePlans,
  useSubscription,
  useTerms,
} from '../../hooks/useBilling.js';
import { openCheckout } from '../../lib/wompi-widget.js';
import { allAccepted, useCheckoutStore } from '../../useCheckoutStore.js';
import { FiscalStep } from './FiscalStep.js';
import { PlanStep } from './PlanStep.js';
import { PurchaseStepper } from './PurchaseStepper.js';
import { ReviewStep } from './ReviewStep.js';

/** Contract message of the backend 409 for outdated terms (the other 409s must not touch the checkboxes). */
export const TERMS_CHANGED_MESSAGE = 'Los términos cambiaron; acéptalos de nuevo';

function isTermsConflict(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    error.response?.status === 409 &&
    error.response.data?.message === TERMS_CHANGED_MESSAGE
  );
}

const STEP_ANIMATION = 'duration-150 animate-in fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none';

/**
 * Purchase modal: plan → billing data → summary and payment. Closes before opening the Wompi widget:
 * a Radix dialog traps focus and blocks pointer events outside, which would make the widget unusable.
 */
export function PurchaseDialog(): React.ReactElement {
  const navigate = useNavigate();
  const { open, intent, step, selection, acceptances, goTo, close, resetAcceptances } = useCheckoutStore();
  const subscription = useSubscription();
  const plans = usePayablePlans();
  const profile = useFiscalProfile();
  const terms = useTerms();
  const createAttempt = useCreateAttempt();

  const editingFiscal = intent === 'edit-fiscal';

  const pay = (): void => {
    if (!selection || !terms.data) return;
    const versionOf = (type: 'terms' | 'privacy'): string =>
      terms.data.sofiapp.find((d) => d.type === type)?.version ?? '';
    createAttempt.mutate(
      {
        planId: selection.planId,
        period: selection.period,
        acceptances: { sofiTermsVersion: versionOf('terms'), dataPolicyVersion: versionOf('privacy') },
      },
      {
        onSuccess: (checkout) => {
          close();
          openCheckout(checkout, (ref) =>
            navigate(`/settings/billing/return?ref=${encodeURIComponent(ref)}`),
          ).catch(() => toast.error('No pudimos abrir la ventana de pago. Revisa tu conexión e intenta de nuevo.'));
        },
        onError: (error) => {
          if (isTermsConflict(error)) resetAcceptances();
        },
      },
    );
  };

  const handleOpenChange = (next: boolean): void => {
    if (!next) {
      createAttempt.reset();
      close();
    }
  };

  const title = editingFiscal ? 'Datos de facturación' : 'Elige tu plan';
  const description = editingFiscal
    ? 'Con estos datos se emite tu factura electrónica.'
    : 'Pagar por más meses baja el costo mensual.';
  const errorMessage = createAttempt.isError
    ? motivo(createAttempt.error, 'No pudimos iniciar el pago. Intenta de nuevo.')
    : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {!editingFiscal && <PurchaseStepper current={step} />}

        <div key={step} className={STEP_ANIMATION}>
          {editingFiscal ? (
            <FiscalStep mode="edit-fiscal" onSaved={close} />
          ) : step === 'plan' ? (
            <PlanStep plans={plans.data} subscription={subscription.data} />
          ) : step === 'fiscal' ? (
            <FiscalStep mode="purchase" onSaved={() => goTo('review')} />
          ) : (
            <ReviewStep
              plans={plans.data}
              subscription={subscription.data}
              terms={terms.data}
              errorMessage={errorMessage}
            />
          )}
        </div>

        {!editingFiscal && (
          <DialogFooter className="gap-2 sm:justify-between">
            {step === 'plan' ? (
              <Button variant="ghost" onClick={close}>
                Cancelar
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => goTo(step === 'review' ? 'fiscal' : 'plan')}>
                Atrás
              </Button>
            )}
            {step === 'plan' && (
              <Button disabled={!selection} onClick={() => goTo('fiscal')} className="active:scale-[0.98]">
                Continuar
              </Button>
            )}
            {step === 'fiscal' && profile.data?.complete && (
              <Button onClick={() => goTo('review')} className="active:scale-[0.98]">
                Continuar
              </Button>
            )}
            {step === 'review' && (
              <Button
                disabled={!allAccepted(acceptances) || !terms.data || createAttempt.isPending}
                onClick={pay}
                className="active:scale-[0.98]"
              >
                {createAttempt.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Lock className="size-4" aria-hidden="true" />
                )}
                {createAttempt.isPending ? 'Abriendo el pago…' : 'Pagar'}
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
