import { useMemo } from 'react';
import type { PeriodoCobro } from '@sofiapp/shared';
import { PlanPeriodPicker } from '@/components/billing';
import { Skeleton } from '@/components/ui/skeleton';
import { catalogPlanToCardData } from '../../lib/to-plan-card.js';
import { lowerTierReasons } from '../../lib/plan-eligibility.js';
import { useCheckoutStore } from '../../useCheckoutStore.js';
import type { ICatalogPlan, ISubscription } from '../../types/index.js';

interface Props {
  plans: ICatalogPlan[] | undefined;
  subscription: ISubscription | undefined;
}

/** Step 1: pick plan and period. With a current plan, lower tiers are disabled (ADR 0024 §5). */
export function PlanStep({ plans, subscription }: Props): React.ReactElement {
  const selection = useCheckoutStore((s) => s.selection);
  const select = useCheckoutStore((s) => s.select);

  const cards = useMemo(() => (plans ?? []).map(catalogPlanToCardData), [plans]);
  const reasons = useMemo(() => lowerTierReasons(plans ?? [], subscription), [plans, subscription]);
  const defaultPeriods = useMemo<Partial<Record<string, PeriodoCobro>>>(
    () => (subscription?.planId && subscription.periodo ? { [subscription.planId]: subscription.periodo } : {}),
    [subscription],
  );

  if (!plans) return <Skeleton className="h-64 w-full" aria-label="Cargando los planes" />;
  if (plans.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Por ahora no hay planes disponibles para pagar en línea. Escríbenos y activamos tu cuenta.
      </p>
    );
  }
  return (
    <PlanPeriodPicker
      plans={cards}
      value={selection}
      onChange={select}
      label="Planes disponibles"
      disabledReasons={reasons}
      defaultPeriods={defaultPeriods}
    />
  );
}
