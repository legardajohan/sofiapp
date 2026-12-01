import { Separator } from '@/components/ui/separator';
import { PERIOD_LABEL, formatCop, formatDate, periodDurationText } from '../lib/format.js';
import { isCurrent } from '../lib/plan-eligibility.js';
import type { ICatalogPlan, ISubscription, PeriodoCobro } from '../types/index.js';

interface Props {
  plan: ICatalogPlan;
  period: PeriodoCobro;
  subscription: ISubscription | undefined;
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }): React.ReactElement {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={strong ? 'text-sm font-medium text-foreground' : 'text-sm text-muted-foreground'}>{label}</dt>
      <dd className={strong ? 'text-xl font-semibold tabular-nums text-foreground' : 'text-sm tabular-nums text-foreground'}>
        {value}
      </dd>
    </div>
  );
}

/** What happens to the validity once the payment is approved (the backend computes the final date). */
function validityLine(plan: ICatalogPlan, period: PeriodoCobro, subscription: ISubscription | undefined): string {
  const duration = periodDurationText(period);
  if (subscription && isCurrent(subscription) && subscription.vigenciaHasta) {
    return `${plan.name} aplica desde que se apruebe el pago. Los ${duration} se suman a tu vigencia actual (hasta el ${formatDate(subscription.vigenciaHasta)}).`;
  }
  return `Tu plan queda vigente desde que se apruebe el pago, por ${duration}.`;
}

/** Order summary. The base / VAT / total breakdown comes as-is from the backend. */
export function CheckoutSummary({ plan, period, subscription }: Props): React.ReactElement | null {
  const price = plan.prices[period];
  if (!price) return null;
  return (
    <section aria-label="Resumen del pago" className="space-y-3 rounded-lg border bg-card p-4">
      <div>
        <p className="font-semibold text-foreground">{plan.name}</p>
        <p className="text-sm text-muted-foreground">
          {PERIOD_LABEL[period]} · {periodDurationText(period)}
        </p>
      </div>
      <Separator />
      <dl className="space-y-2">
        <Line label="Base" value={formatCop(price.baseCop)} />
        <Line label="IVA 19 %" value={formatCop(price.vatCop)} />
      </dl>
      <Separator />
      <dl>
        <Line label="Total a pagar" value={formatCop(price.totalCop)} strong />
      </dl>
      <p className="text-sm text-muted-foreground">{validityLine(plan, period, subscription)}</p>
    </section>
  );
}
