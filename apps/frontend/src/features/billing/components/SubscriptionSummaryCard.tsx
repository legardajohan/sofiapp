import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { PendingReactivationNotice } from './PendingReactivationNotice.js';
import { PERIOD_LABEL, formatDate } from '../lib/format.js';
import type { ISubscription } from '../types/index.js';

// Keys are the legacy subscription states (HT-PAY-04); values are the user-facing labels.
const STATUS: Record<ISubscription['estado'], { text: string; variant: 'success' | 'destructive' | 'secondary' }> = {
  activa: { text: 'Activa', variant: 'success' },
  vencida: { text: 'Vencida', variant: 'destructive' },
  sin_plan: { text: 'Sin plan', variant: 'secondary' },
};

function Details({ subscription }: { subscription: ISubscription }): React.ReactElement {
  if (subscription.estado === 'sin_plan') {
    return <p className="text-sm text-muted-foreground">Elige un plan para activar tu cuenta.</p>;
  }
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{subscription.planName ?? 'Plan contratado'}</span>
      {subscription.periodo && <span>· {PERIOD_LABEL[subscription.periodo]}</span>}
      {subscription.vigenciaHasta && (
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="size-3.5" aria-hidden="true" />
          {subscription.estado === 'vencida' ? 'Venció el' : 'Vigente hasta el'} {formatDate(subscription.vigenciaHasta)}
        </span>
      )}
    </p>
  );
}

/** Current subscription state: a single line, no nested card. */
export function SubscriptionSummaryCard({
  subscription,
}: {
  subscription: ISubscription | undefined;
}): React.ReactElement {
  if (!subscription) return <Skeleton className="h-16 w-full" aria-label="Cargando la suscripción" />;
  const status = STATUS[subscription.estado];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
        <div className="space-y-1">
          <h2 className="text-sm font-medium text-foreground">Tu suscripción</h2>
          <Details subscription={subscription} />
        </div>
        <Badge variant={status.variant}>{status.text}</Badge>
      </div>
      {subscription.pendingReactivation && <PendingReactivationNotice />}
    </div>
  );
}
