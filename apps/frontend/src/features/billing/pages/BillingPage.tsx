import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FiscalProfileForm } from '../components/FiscalProfileForm.js';
import { LegalAcceptance } from '../components/LegalAcceptance.js';
import { CheckoutSummary } from '../components/CheckoutSummary.js';
import { PaymentHistoryTable } from '../components/PaymentHistoryTable.js';
import { PeriodToggle } from '../components/PeriodToggle.js';
import { PlanOptionCard } from '../components/PlanOptionCard.js';
import { SubscriptionSummaryCard } from '../components/SubscriptionSummaryCard.js';
import {
  useCreateAttempt,
  useFiscalProfile,
  usePayablePlans,
  usePayments,
  useSaveFiscalProfile,
  useSubscription,
  useTerms,
} from '../hooks/useBilling.js';
import { PERIOD_LABEL } from '../lib/format.js';
import { openCheckout } from '../lib/wompi-widget.js';
import { allAccepted, useCheckoutStore } from '../useCheckoutStore.js';
import type { PeriodoCobro } from '../types/index.js';

const PERIOD_ORDER = Object.keys(PERIOD_LABEL) as PeriodoCobro[];

function Section({
  number,
  title,
  description,
  children,
}: {
  number: number;
  title: string;
  description?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const id = `section-${number}`;
  return (
    <section aria-labelledby={id} className="space-y-4">
      <header className="flex items-start gap-3">
        {/* A real sequence (plan → data → acceptances): the number carries order. */}
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
        >
          {number}
        </span>
        <div>
          <h2 id={id} className="text-base font-semibold text-foreground">
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </header>
      <div className="sm:pl-9">{children}</div>
    </section>
  );
}

/**
 * Principal user billing (HU-BILL-02): plan and period → fiscal data → acceptances → payment in the
 * Wompi widget. The amount NEVER comes from here: the backend takes it from the plan.
 */
export function BillingPage(): React.ReactElement {
  const navigate = useNavigate();
  const subscription = useSubscription();
  const plans = usePayablePlans();
  const profile = useFiscalProfile();
  const terms = useTerms();
  const saveProfile = useSaveFiscalProfile();
  const createAttempt = useCreateAttempt();
  const [paymentsPage, setPaymentsPage] = useState(1);
  const payments = usePayments(paymentsPage);

  const { planId, period, acceptances, selectPlan, selectPeriod, resetAcceptances } = useCheckoutStore();

  const availablePeriods = useMemo<PeriodoCobro[]>(() => {
    const list = plans.data ?? [];
    return PERIOD_ORDER.filter((p) => list.some((plan) => plan.prices[p]));
  }, [plans.data]);

  // The chosen period must exist; if not (or none chosen yet), take the first available one.
  useEffect(() => {
    if (availablePeriods.length === 0) return;
    if (!period || !availablePeriods.includes(period)) selectPeriod(availablePeriods[0] as PeriodoCobro);
  }, [availablePeriods, period, selectPeriod]);

  const plansForPeriod = useMemo(
    () => (period ? (plans.data ?? []).filter((p) => p.prices[period]) : []),
    [plans.data, period],
  );
  const selectedPlan = plansForPeriod.find((p) => p.id === planId) ?? null;

  const missing: string[] = [];
  if (!selectedPlan) missing.push('elegir un plan');
  if (!profile.data?.complete) missing.push('guardar tus datos de facturación');
  if (!allAccepted(acceptances)) missing.push('aceptar los términos');

  const pay = (): void => {
    if (!selectedPlan || !period || !terms.data) return;
    const versionOf = (type: 'terms' | 'privacy'): string =>
      terms.data.sofiapp.find((d) => d.type === type)?.version ?? '';
    createAttempt.mutate(
      {
        planId: selectedPlan.id,
        period,
        acceptances: {
          wompiAcceptanceToken: terms.data.wompi.aceptacion.token,
          wompiPersonalDataToken: terms.data.wompi.datosPersonales.token,
          sofiTermsVersion: versionOf('terms'),
          dataPolicyVersion: versionOf('privacy'),
        },
      },
      {
        onSuccess: (checkout) => {
          openCheckout(checkout, (ref) => navigate(`/settings/billing/return?ref=${encodeURIComponent(ref)}`)).catch(
            () => toast.error('No pudimos abrir la ventana de pago. Revisa tu conexión e intenta de nuevo.'),
          );
        },
        onError: (error) => {
          // 409 for outdated terms: they must be accepted again (the tokens were already refreshed).
          if (axios.isAxiosError(error) && error.response?.status === 409) resetAcceptances();
        },
      },
    );
  };

  const loadFailed = plans.isError || profile.isError || terms.isError || subscription.isError;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Facturación</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Elige tu plan, deja tus datos de facturación y paga con tarjeta, PSE o Nequi.
        </p>
      </header>

      <SubscriptionSummaryCard subscription={subscription.data} />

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
                void terms.refetch();
                void subscription.refetch();
              }}
            >
              <RefreshCw className="size-3.5" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-10">
          <Section number={1} title="Plan y periodo" description="Pagar por más meses baja el costo mensual.">
            {plans.isPending ? (
              <Skeleton className="h-48 w-full" aria-label="Cargando los planes" />
            ) : plansForPeriod.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Por ahora no hay planes disponibles para pagar en línea. Escríbenos y activamos tu cuenta.
              </p>
            ) : (
              <div className="space-y-4">
                <PeriodToggle available={availablePeriods} value={period} onChange={selectPeriod} />
                <div
                  role="radiogroup"
                  aria-label="Plan"
                  className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]"
                >
                  {period &&
                    plansForPeriod.map((plan) => (
                      <PlanOptionCard
                        key={plan.id}
                        plan={plan}
                        period={period}
                        selected={plan.id === selectedPlan?.id}
                        onSelect={() => selectPlan(plan.id)}
                      />
                    ))}
                </div>
              </div>
            )}
          </Section>

          <Section
            number={2}
            title="Datos de facturación"
            description="Con estos datos se emite tu factura electrónica. Los puedes editar cuando quieras."
          >
            {profile.data ? (
              <FiscalProfileForm
                key={profile.data.profile.updatedAt ?? 'new'}
                state={profile.data}
                saving={saveProfile.isPending}
                onSave={(p) => saveProfile.mutate(p)}
              />
            ) : (
              <Skeleton className="h-72 w-full" aria-label="Cargando tus datos" />
            )}
          </Section>

          <Section number={3} title="Aceptaciones" description="Necesitamos las cuatro para poder cobrar.">
            <LegalAcceptance terms={terms.data} />
          </Section>
        </div>

        <div className="lg:sticky lg:top-6">
          <CheckoutSummary
            plan={selectedPlan}
            period={period}
            missing={missing}
            paying={createAttempt.isPending}
            onPay={pay}
          />
        </div>
      </div>

      <section aria-labelledby="payment-history" className="space-y-3 border-t pt-6">
        <h2 id="payment-history" className="text-base font-semibold text-foreground">
          Historial de pagos
        </h2>
        <PaymentHistoryTable data={payments.data} loading={payments.isPending} page={paymentsPage} onPage={setPaymentsPage} />
      </section>
    </div>
  );
}
