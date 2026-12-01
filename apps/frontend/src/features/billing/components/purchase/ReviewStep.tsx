import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFiscalProfile } from '../../hooks/useBilling.js';
import { CheckoutSummary } from '../CheckoutSummary.js';
import { LegalAcceptance } from '../LegalAcceptance.js';
import { useCheckoutStore } from '../../useCheckoutStore.js';
import type { ICatalogPlan, ISubscription, ITerms } from '../../types/index.js';

interface Props {
  plans: ICatalogPlan[] | undefined;
  subscription: ISubscription | undefined;
  terms: ITerms | undefined;
  /** Message of the last failed payment attempt, if any. */
  errorMessage: string | null;
}

/** Step 3: breakdown, billing data in one line, the two SofiApp acceptances. «Pagar» lives in the footer. */
export function ReviewStep({ plans, subscription, terms, errorMessage }: Props): React.ReactElement {
  const selection = useCheckoutStore((s) => s.selection);
  const goTo = useCheckoutStore((s) => s.goTo);
  const profile = useFiscalProfile();

  const plan = plans?.find((p) => p.id === selection?.planId);
  if (!plans) return <Skeleton className="h-48 w-full" aria-label="Cargando el resumen" />;
  if (!plan || !selection) {
    return <p className="text-sm text-muted-foreground">Elige un plan para ver el total.</p>;
  }

  const p = profile.data?.profile;
  return (
    <div className="space-y-5">
      <CheckoutSummary plan={plan} period={selection.period} subscription={subscription} />

      {p && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <span>
            Facturamos a <span className="font-medium text-foreground">{p.legalName}</span> ({p.documentType}{' '}
            {p.documentNumber}
            {p.checkDigit ? `-${p.checkDigit}` : ''})
          </span>
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => goTo('fiscal')}>
            Cambiar
          </Button>
        </p>
      )}

      <LegalAcceptance terms={terms} />

      <p className="text-sm text-muted-foreground">
        Pagas en la ventana segura de Wompi, con tarjeta, PSE o Nequi. Wompi te pedirá aceptar sus términos.
      </p>

      {errorMessage && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
