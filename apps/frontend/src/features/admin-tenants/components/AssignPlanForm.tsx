import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PlanPeriodPicker, type PlanPeriodSelection } from '@/components/billing';
import { Button } from '@/components/ui/button';
import { assignTenantPlan } from '../../../api/admin-tenants.js';
import { formatDate } from '../../billing/lib/format.js';
import { adminPlanToCardData } from '../../admin-plans/lib/to-plan-card.js';
import type { IPlan } from '../../admin-plans/types/index.js';
import { TENANT_SUBSCRIPTION_KEY } from '../hooks/useTenantSubscription.js';
import type { IAdminSubscription, IAssignPlanResponse } from '../types/index.js';

interface Props {
  tenantId: string;
  plans: IPlan[];
  subscription: IAdminSubscription | undefined;
}

function errorMessage(err: unknown): string {
  const message = (err as { response?: { data?: { message?: string } } } | null)?.response?.data?.message;
  return message ?? 'No se pudo activar el plan. Intenta de nuevo.';
}

/**
 * «Activar o renovar»: plan + period are picked on the cards and nothing is sent until the superadmin
 * confirms (an accidental click would add months to a vigente subscription).
 */
export function AssignPlanForm({ tenantId, plans, subscription }: Props): React.ReactElement {
  const queryClient = useQueryClient();
  const [selection, setSelection] = useState<PlanPeriodSelection | null>(null);
  const cards = useMemo(() => plans.map(adminPlanToCardData), [plans]);

  const mutation = useMutation<IAssignPlanResponse, unknown, PlanPeriodSelection>({
    mutationFn: (payload) => assignTenantPlan(tenantId, payload),
    onSuccess: () => {
      toast.success('Plan activado');
      void queryClient.invalidateQueries({ queryKey: ['tenant-usage', tenantId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] });
      void queryClient.invalidateQueries({ queryKey: [TENANT_SUBSCRIPTION_KEY, tenantId] });
    },
  });

  const isActive = subscription?.estado === 'activa';
  const stillValid =
    isActive && subscription?.vigenciaHasta ? new Date(subscription.vigenciaHasta) > new Date() : false;
  const defaultPeriods =
    subscription?.planId && subscription.periodo ? { [subscription.planId]: subscription.periodo } : undefined;
  const result = mutation.data?.subscription;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground">Activar o renovar</h3>
      <PlanPeriodPicker
        plans={cards}
        value={selection}
        onChange={setSelection}
        label="Plan y periodo a activar"
        defaultPeriods={defaultPeriods}
        disabled={mutation.isPending}
      />
      <p className="text-xs text-muted-foreground">
        {stillValid && subscription?.vigenciaHasta
          ? `El periodo se suma a la vigencia actual (hasta el ${formatDate(subscription.vigenciaHasta)}).`
          : 'La vigencia empieza hoy.'}
      </p>
      <Button
        type="button"
        size="sm"
        disabled={selection === null || mutation.isPending}
        onClick={() => selection && mutation.mutate(selection)}
      >
        {mutation.isPending && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {isActive ? 'Renovar plan' : 'Activar plan'}
      </Button>
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(mutation.error)}
        </p>
      )}
      {result?.vigenciaDesde && result.vigenciaHasta && (
        <p className="flex items-center gap-1.5 text-sm text-foreground">
          <CalendarCheck className="size-4 text-success" aria-hidden="true" />
          Vigente del {formatDate(result.vigenciaDesde)} al {formatDate(result.vigenciaHasta)}
        </p>
      )}
    </div>
  );
}
