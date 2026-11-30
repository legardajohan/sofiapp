import { useQuery } from '@tanstack/react-query';
import { getTenantUsage } from '../../../api/admin-tenants.js';
import type { IPlan } from '../../admin-plans/types/index.js';
import { useTenantSubscription } from '../hooks/useTenantSubscription.js';
import { AssignPlanForm } from './AssignPlanForm.js';
import { ChangePlanDialog } from './ChangePlanDialog.js';
import { SubscriptionSummary } from './SubscriptionSummary.js';
import type { QuotaMetric } from '../types/index.js';

interface Props {
  tenantId: string;
  tenantName: string;
  plans: IPlan[];
}

const METRIC_LABELS: Record<QuotaMetric, string> = {
  usuarios: 'Usuarios',
  administradores: 'Administradores',
  mensajesMes: 'Mensajes / mes',
  leads: 'Leads',
  campanasMes: 'Campañas / mes',
};

const METRIC_ORDER: QuotaMetric[] = [
  'usuarios',
  'administradores',
  'mensajesMes',
  'leads',
  'campanasMes',
];

function barColor(porcentaje: number): string {
  if (porcentaje >= 100) return 'bg-destructive';
  if (porcentaje >= 80) return 'bg-warning';
  return 'bg-primary';
}

export function TenantUsagePanel({ tenantId, tenantName, plans }: Props): React.ReactElement {
  const { data: subscription } = useTenantSubscription(tenantId);
  const currentPlanName = plans.find((p) => p._id === subscription?.planId)?.nombre ?? null;
  const { data, isLoading, isError } = useQuery({
    queryKey: ['tenant-usage', tenantId],
    queryFn: () => getTenantUsage(tenantId),
  });

  return (
    <div className="mt-4 border-t border-border pt-4">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Plan</h3>
        <SubscriptionSummary subscription={subscription} planName={currentPlanName} />
        <ChangePlanDialog
          tenantId={tenantId}
          tenantName={tenantName}
          plans={plans}
          subscription={subscription}
        />
      </section>

      <div className="mt-5">
        <AssignPlanForm tenantId={tenantId} plans={plans} subscription={subscription} />
      </div>

      <h3 className="mb-3 mt-5 text-sm font-semibold text-foreground">Consumo del periodo</h3>

      {isLoading && <p className="text-sm text-muted-foreground">Cargando consumo…</p>}
      {isError && <p className="text-sm text-destructive">No se pudo cargar el consumo.</p>}

      {data && (
        <>
          {data.plan === null && (
            <p className="mb-2 rounded bg-warning-subtle px-3 py-2 text-xs text-foreground">
              La empresa no tiene un plan asignado: no se aplican límites.
            </p>
          )}
          <p className="mb-2 text-xs text-muted-foreground">Periodo {data.periodo}</p>
          <div className="space-y-3">
            {METRIC_ORDER.map((metric) => {
              const m = data.metrics[metric];
              const pct = Math.min(m.porcentaje, 100);
              return (
                <div key={metric}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{METRIC_LABELS[metric]}</span>
                    <span
                      className={
                        m.porcentaje >= 80
                          ? 'font-medium text-warning'
                          : 'text-muted-foreground'
                      }
                    >
                      {m.usado} / {m.limite} ({m.porcentaje}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded bg-muted">
                    <div className={`h-full ${barColor(m.porcentaje)}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
