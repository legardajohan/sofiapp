import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { usePaymentMethod } from '../../hooks/useBilling.js';
import { getNextChargeText, getRenewalNotices } from '../../lib/auto-renew.js';
import { formatCop, formatDate } from '../../lib/format.js';
import { renewableSelection } from '../../lib/plan-eligibility.js';
import { useCheckoutStore } from '../../useCheckoutStore.js';
import type { ICatalogPlan, ISubscription } from '../../types/index.js';
import { AutoRenewSwitch } from './AutoRenewSwitch.js';
import { RemoveCardDialog } from './RemoveCardDialog.js';
import { RenewalNotices } from './RenewalNotices.js';
import { SavedCardDialog } from './SavedCardDialog.js';
import { SavedCardSummary } from './SavedCardSummary.js';
import { getWompiPublicKey, useSavedCardFlow } from './useSavedCardFlow.js';

interface Props {
  subscription: ISubscription;
  plans: ICatalogPlan[];
  fiscalComplete: boolean;
}

/** «Cobro automático» region of Billing (HU-BILL-12): saved card, switch, next charge and notices. */
export function AutoRenewSection({ subscription, plans, fiscalComplete }: Props): React.ReactElement {
  const paymentMethod = usePaymentMethod();
  const view = paymentMethod.data;
  const flow = useSavedCardFlow(view);
  const openPurchase = useCheckoutStore((s) => s.openPurchase);
  const [removeOpen, setRemoveOpen] = useState(false);
  const active = subscription.estado === 'activa';
  const card = view?.card ?? null;
  const next = getNextChargeText(subscription, new Date());

  return (
    <section aria-labelledby="auto-renew" className="space-y-3">
      <h2 id="auto-renew" className="text-base font-semibold text-foreground">
        Cobro automático
      </h2>

      <RenewalNotices
        notices={getRenewalNotices(subscription)}
        onPay={() => openPurchase(renewableSelection(plans, subscription))}
        onViewPlans={() => openPurchase()}
        onChangeCard={() => flow.start('change')}
      />

      {paymentMethod.isPending ? (
        <Skeleton className="h-16 w-full rounded-lg" aria-label="Cargando la tarjeta" />
      ) : paymentMethod.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">No pudimos cargar tu tarjeta</p>
          <Button variant="outline" size="sm" onClick={() => void paymentMethod.refetch()}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Reintentar
          </Button>
        </div>
      ) : (
        <SavedCardSummary
          card={card}
          canTokenize={getWompiPublicKey() !== ''}
          onAdd={() => flow.start('add')}
          onChange={() => flow.start('change')}
          onRemove={() => setRemoveOpen(true)}
        />
      )}

      {active && (
        <AutoRenewSwitch autoRenew={subscription.autoRenew} hasCard={card !== null} fiscalComplete={fiscalComplete} />
      )}

      {next?.kind === 'scheduled' && (
        <p className="text-sm text-muted-foreground">
          Próximo cobro: <span className="font-medium text-foreground">{formatDate(next.at)}</span>
          {next.amountCop !== null && (
            <>
              {' · '}
              <span className="font-medium tabular-nums text-foreground">{formatCop(next.amountCop)}</span>
            </>
          )}
        </p>
      )}
      {next?.kind === 'imminent' && (
        <p className="text-sm text-muted-foreground">Cobraremos tu renovación en las próximas horas</p>
      )}

      <SavedCardDialog flow={flow} view={view} onRetryTerms={() => void paymentMethod.refetch()} />
      <RemoveCardDialog open={removeOpen} onOpenChange={setRemoveOpen} />
    </section>
  );
}
