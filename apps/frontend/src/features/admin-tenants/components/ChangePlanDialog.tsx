import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PlanCard, restrictToPeriod } from '@/components/billing';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { RadioGroup } from '@/components/ui/radio-group';
import { changeTenantPlan } from '../../../api/admin-tenants.js';
import { formatDate } from '../../billing/lib/format.js';
import { adminPlanToCardData } from '../../admin-plans/lib/to-plan-card.js';
import type { IPlan } from '../../admin-plans/types/index.js';
import { TENANT_SUBSCRIPTION_KEY } from '../hooks/useTenantSubscription.js';
import type { IAdminSubscription, IChangePlanResponse } from '../types/index.js';
import { SubscriptionSummary } from './SubscriptionSummary.js';

interface Props {
  tenantId: string;
  tenantName: string;
  plans: IPlan[];
  subscription: IAdminSubscription | undefined;
}

type Step = 'choose' | 'confirm';

function errorMessage(err: unknown): string {
  const message = (err as { response?: { data?: { message?: string } } } | null)?.response?.data?.message;
  return message ?? 'No se pudo cambiar el plan. Intenta de nuevo.';
}

/**
 * «Cambiar plan» (ADR 0024 §4): swaps the plan and keeps period and validity. Two steps, so a stray
 * click on a card never changes anything: choose, then confirm with the consequence spelled out.
 */
export function ChangePlanDialog({
  tenantId,
  tenantName,
  plans,
  subscription,
}: Props): React.ReactElement {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('choose');
  const [targetId, setTargetId] = useState('');

  const hasSubscription = subscription !== undefined && subscription.estado !== 'sin_plan';
  const period = subscription?.periodo ?? null;
  const currentPlan = plans.find((p) => p._id === subscription?.planId);
  const target = plans.find((p) => p._id === targetId);
  const cards = useMemo(
    () => plans.map((p) => restrictToPeriod(adminPlanToCardData(p), period)),
    [plans, period],
  );

  const reset = (): void => {
    setStep('choose');
    setTargetId('');
  };

  const mutation = useMutation<IChangePlanResponse, unknown, string>({
    mutationFn: (planId) => changeTenantPlan(tenantId, { planId }),
    onSuccess: () => {
      toast.success('Plan cambiado');
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] });
      void queryClient.invalidateQueries({ queryKey: ['tenant-usage', tenantId] });
      void queryClient.invalidateQueries({ queryKey: [TENANT_SUBSCRIPTION_KEY, tenantId] });
      setOpen(false);
      reset();
    },
  });

  const handleOpenChange = (next: boolean): void => {
    if (mutation.isPending) return;
    setOpen(next);
    if (!next) {
      reset();
      mutation.reset();
    }
  };

  const until = subscription?.vigenciaHasta ? formatDate(subscription.vigenciaHasta) : null;

  return (
    <div className="space-y-1.5">
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasSubscription}
            aria-describedby={hasSubscription ? undefined : 'change-plan-hint'}
          >
            Cambiar plan
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Cambiar plan de {tenantName}</DialogTitle>
            <DialogDescription>
              {step === 'choose'
                ? 'Elige el plan nuevo. El periodo y la vigencia se conservan.'
                : 'Revisa el cambio antes de confirmar.'}
            </DialogDescription>
          </DialogHeader>

          {step === 'choose' ? (
            <div className="space-y-3">
              <SubscriptionSummary subscription={subscription} planName={currentPlan?.nombre ?? null} />
              <p className="text-sm font-medium text-foreground">La vigencia no cambia.</p>
              <RadioGroup
                aria-label="Plan nuevo"
                value={targetId}
                onValueChange={setTargetId}
                className="grid gap-6 p-2 pt-4 sm:grid-cols-2"
              >
                {cards.map((card) => {
                  const isCurrent = card.id === subscription?.planId;
                  return (
                    <PlanCard
                      key={card.id}
                      mode="selectable"
                      plan={card}
                      selected={targetId === card.id}
                      onSelect={() => setTargetId(card.id)}
                      disabled={isCurrent}
                      {...(isCurrent ? { disabledReason: 'Plan actual' } : {})}
                    />
                  );
                })}
              </RadioGroup>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="button" disabled={target === undefined} onClick={() => setStep('confirm')}>
                  Continuar
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-foreground">
                <span className="font-semibold">
                  {currentPlan?.nombre ?? 'Plan actual'} → {target?.nombre}
                </span>
                . Periodo y vigencia{until ? ` hasta el ${until}` : ''} no cambian. No se cobra ni se
                factura.
              </p>
              {mutation.isError && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(mutation.error)}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => {
                    mutation.reset();
                    setStep('choose');
                  }}
                >
                  Volver
                </Button>
                <Button
                  type="button"
                  disabled={mutation.isPending || target === undefined}
                  onClick={() => target && mutation.mutate(target._id)}
                >
                  {mutation.isPending && (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  )}
                  Confirmar cambio
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {!hasSubscription && (
        <p id="change-plan-hint" className="text-xs text-muted-foreground">
          Primero activa un plan
        </p>
      )}
    </div>
  );
}
