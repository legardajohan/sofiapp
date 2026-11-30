import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PERIODOS_COBRO } from '@sofiapp/shared';
import type { PeriodoCobro } from '@sofiapp/shared';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { assignTenantPlan } from '../../../api/admin-tenants.js';
import { PeriodToggle } from '../../billing/components/PeriodToggle.js';
import { formatDate } from '../../billing/lib/format.js';
import type { IAssignPlanResponse } from '../types/index.js';

interface PlanOption {
  _id: string;
  nombre: string;
}

interface Props {
  tenantId: string;
  plans: PlanOption[];
}

function errorMessage(err: unknown): string {
  const message = (err as { response?: { data?: { message?: string } } } | null)?.response?.data?.message;
  return message ?? 'No se pudo activar el plan. Intenta de nuevo.';
}

/**
 * Manual activation: plan and period are both required and nothing is sent until the superadmin
 * confirms (an accidental change would add months to a vigente subscription).
 */
export function AssignPlanForm({ tenantId, plans }: Props): React.ReactElement {
  const queryClient = useQueryClient();
  const [planId, setPlanId] = useState('');
  const [period, setPeriod] = useState<PeriodoCobro | null>(null);

  const mutation = useMutation<IAssignPlanResponse, unknown, { planId: string; period: PeriodoCobro }>({
    mutationFn: (payload) => assignTenantPlan(tenantId, payload),
    onSuccess: () => {
      toast.success('Plan activado');
      void queryClient.invalidateQueries({ queryKey: ['tenant-usage', tenantId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] });
    },
  });

  const subscription = mutation.data?.subscription;
  const canSubmit = planId !== '' && period !== null && !mutation.isPending;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground">Activar plan</h3>
      <div className="space-y-1.5">
        <Select value={planId} onValueChange={setPlanId} disabled={mutation.isPending}>
          <SelectTrigger aria-label="Plan">
            <SelectValue placeholder="Elige un plan" />
          </SelectTrigger>
          <SelectContent>
            {plans.map((p) => (
              <SelectItem key={p._id} value={p._id}>
                {p.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <PeriodToggle available={[...PERIODOS_COBRO]} value={period} onChange={setPeriod} />
        <p className="text-xs text-muted-foreground">
          Si la suscripción está vigente, el periodo se suma a la vigencia actual.
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        disabled={!canSubmit}
        onClick={() => period && mutation.mutate({ planId, period })}
      >
        {mutation.isPending && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        Activar plan
      </Button>
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(mutation.error)}
        </p>
      )}
      {subscription?.vigenciaDesde && subscription.vigenciaHasta && (
        <p className="flex items-center gap-1.5 text-sm text-foreground">
          <CalendarCheck className="size-4 text-success" aria-hidden="true" />
          Vigente del {formatDate(subscription.vigenciaDesde)} al {formatDate(subscription.vigenciaHasta)}
        </p>
      )}
    </div>
  );
}
