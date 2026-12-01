import { CalendarClock } from 'lucide-react';
import { PlanCard, restrictToPeriod, type PlanPeriodSelection } from '@/components/billing';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PERIOD_LABEL, daysRemainingText, validityRangeText } from '../lib/format.js';
import { catalogPlanToCardData } from '../lib/to-plan-card.js';
import type { ISubscription } from '../types/index.js';

interface Props {
  subscription: ISubscription;
  /** Plan and period «Renovar» opens with; null hides the button (the plan is not payable any more). */
  renewal: PlanPeriodSelection | null;
  canUpgrade: boolean;
  onRenew: () => void;
  onUpgrade: () => void;
}

const LOW_DAYS = 7;

function Footer({ subscription, renewal, canUpgrade, onRenew, onUpgrade }: Props): React.ReactElement {
  const range = validityRangeText(subscription.vigenciaDesde, subscription.vigenciaHasta);
  const days = subscription.daysRemaining;
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {subscription.periodo && (
          <span className="font-medium text-foreground">{PERIOD_LABEL[subscription.periodo]}</span>
        )}
        {range && (
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="size-3.5" aria-hidden="true" />
            {range}
          </span>
        )}
        {days !== null && (
          <span className={cn('font-medium', days <= LOW_DAYS ? 'text-warning' : 'text-foreground')}>
            {daysRemainingText(days)}
          </span>
        )}
      </p>
      {(renewal || canUpgrade) && (
        <div className="flex flex-wrap gap-2">
          {renewal && (
            <Button onClick={onRenew} className="active:scale-[0.98]">
              Renovar
            </Button>
          )}
          {canUpgrade && (
            <Button variant="outline" onClick={onUpgrade} className="active:scale-[0.98]">
              Mejorar plan
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The contracted plan: the shared `PlanCard` in display mode, limited to the contracted period, with
 * the status, validity and the «Renovar» / «Mejorar plan» actions in its footer.
 */
export function CurrentPlanCard(props: Props): React.ReactElement {
  const { subscription } = props;
  if (!subscription.plan) {
    // The contracted plan no longer exists: keep the data we do have.
    return (
      <div className="space-y-3 rounded-2xl border bg-card p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {subscription.planName ?? 'Plan contratado'}
          </h2>
          <Badge variant="success">Activa</Badge>
        </div>
        <Footer {...props} />
      </div>
    );
  }
  const card = catalogPlanToCardData(subscription.plan);
  // If the contracted period lost its price, the full card (with its period selector) is shown.
  const restricted = restrictToPeriod(card, subscription.periodo);
  const data = Object.keys(restricted.prices).length > 0 ? restricted : card;
  return (
    <PlanCard mode="display" plan={data} badges={<Badge variant="success">Activa</Badge>} footer={<Footer {...props} />} />
  );
}
