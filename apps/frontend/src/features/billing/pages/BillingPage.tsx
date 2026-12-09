import { useState } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AutoRenewSection } from '../components/auto-renew/AutoRenewSection.js';
import { BillingEmptyState } from '../components/BillingEmptyState.js';
import { CurrentPlanCard } from '../components/CurrentPlanCard.js';
import { FiscalProfileSummary } from '../components/FiscalProfileSummary.js';
import { PaymentHistoryTable } from '../components/PaymentHistoryTable.js';
import { PendingReactivationNotice } from '../components/PendingReactivationNotice.js';
import { PurchaseDialog } from '../components/purchase/PurchaseDialog.js';
import { usePurchaseUrl } from '../components/purchase/usePurchaseUrl.js';
import { useFiscalProfile, usePayablePlans, usePaymentMethod, usePayments, useSubscription } from '../hooks/useBilling.js';
import { isSectionVisible } from '../lib/auto-renew.js';
import { canUpgrade, renewableSelection } from '../lib/plan-eligibility.js';
import { useCheckoutStore } from '../useCheckoutStore.js';
import type { ICatalogPlan, ISubscription } from '../types/index.js';

interface CurrentPlanProps {
  subscription: ISubscription;
  plans: ICatalogPlan[];
}

function CurrentPlan({ subscription, plans }: CurrentPlanProps): React.ReactElement {
  const openPurchase = useCheckoutStore((s) => s.openPurchase);
  const renewal = renewableSelection(plans, subscription);
  return (
    <CurrentPlanCard
      subscription={subscription}
      renewal={renewal}
      canUpgrade={canUpgrade(plans, subscription)}
      onRenew={() => openPurchase(renewal)}
      onUpgrade={() => openPurchase()}
      chargeInProgress={subscription.renewal.inProgress}
    />
  );
}

/**
 * Principal user billing (HU-BILL-08): the contracted plan (or an empty state), the billing data
 * summary and the payment history. Buying, renewing and upgrading happen in the purchase modal.
 * The amount NEVER comes from here: the backend takes it from the plan.
 */
export function BillingPage(): React.ReactElement {
  const subscription = useSubscription();
  const plans = usePayablePlans();
  const profile = useFiscalProfile();
  const paymentMethod = usePaymentMethod();
  const [paymentsPage, setPaymentsPage] = useState(1);
  const payments = usePayments(paymentsPage);
  const openPurchase = useCheckoutStore((s) => s.openPurchase);
  const openFiscalEdit = useCheckoutStore((s) => s.openFiscalEdit);
  usePurchaseUrl();

  const sub = subscription.data;
  const active = sub?.estado === 'activa';
  const loadFailed = plans.isError || profile.isError || subscription.isError;
  const hasHistory = (payments.data?.total ?? 0) > 0;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Facturación</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tu plan, tus datos de facturación y tus pagos. Pagas con tarjeta, PSE o Nequi.
        </p>
      </header>

      {loadFailed && (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>No pudimos cargar toda la información</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Revisa tu conexión y vuelve a intentarlo.
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void plans.refetch();
                void profile.refetch();
                void subscription.refetch();
              }}
            >
              <RefreshCw className="size-3.5" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {sub?.pendingReactivation && <PendingReactivationNotice />}

      {!sub ? (
        <Skeleton className="h-56 w-full rounded-2xl" aria-label="Cargando la suscripción" />
      ) : active ? (
        <CurrentPlan subscription={sub} plans={plans.data ?? []} />
      ) : (
        <BillingEmptyState subscription={sub} onViewPlans={() => openPurchase()} />
      )}

      {sub && isSectionVisible(sub, paymentMethod.data?.card != null) && (
        <AutoRenewSection
          subscription={sub}
          plans={plans.data ?? []}
          fiscalComplete={profile.data?.complete ?? false}
        />
      )}

      {active && profile.data && (
        <section aria-labelledby="billing-data" className="space-y-3">
          <h2 id="billing-data" className="text-base font-semibold text-foreground">
            Datos de facturación
          </h2>
          {profile.data.complete ? (
            <FiscalProfileSummary profile={profile.data.profile} onEdit={openFiscalEdit} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
              <p className="text-sm text-muted-foreground">
                Completa tus datos de facturación antes de tu próximo pago.
              </p>
              <Button variant="outline" size="sm" onClick={openFiscalEdit}>
                Completar
              </Button>
            </div>
          )}
        </section>
      )}

      {(active || hasHistory) && (
        <section aria-labelledby="payment-history" className="space-y-3 border-t pt-6">
          <h2 id="payment-history" className="text-base font-semibold text-foreground">
            Historial de pagos
          </h2>
          <PaymentHistoryTable
            data={payments.data}
            loading={payments.isPending}
            page={paymentsPage}
            onPage={setPaymentsPage}
          />
        </section>
      )}

      <PurchaseDialog />
    </div>
  );
}
