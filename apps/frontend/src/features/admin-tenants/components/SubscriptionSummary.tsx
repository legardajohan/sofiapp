import { Badge } from '@/components/ui/badge';
import { PERIOD_LABEL, formatDate } from '../../billing/lib/format.js';
import type { IAdminSubscription } from '../types/index.js';

interface Props {
  subscription: IAdminSubscription | undefined;
  planName: string | null;
}

/** One line: plan · period · validity, plus the status badge. «Sin plan» when there is no subscription. */
export function SubscriptionSummary({ subscription, planName }: Props): React.ReactElement {
  if (!subscription) {
    return <p className="text-sm text-muted-foreground">Cargando suscripción…</p>;
  }
  if (subscription.estado === 'sin_plan') {
    return <p className="text-sm text-muted-foreground">Sin plan</p>;
  }

  const period = subscription.periodo ? PERIOD_LABEL[subscription.periodo] : null;
  const validity =
    subscription.vigenciaDesde && subscription.vigenciaHasta
      ? `Vigente del ${formatDate(subscription.vigenciaDesde)} al ${formatDate(subscription.vigenciaHasta)}`
      : null;
  const text = [planName, period, validity].filter(Boolean).join(' · ');

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm font-medium text-foreground">{text}</p>
      {subscription.estado === 'activa' ? (
        <Badge variant="success">Activa</Badge>
      ) : (
        <Badge variant="outline" className="border-transparent bg-warning-subtle text-foreground">
          Vencida
        </Badge>
      )}
    </div>
  );
}
