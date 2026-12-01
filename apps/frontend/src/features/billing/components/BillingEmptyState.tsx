import { CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatDate } from '../lib/format.js';
import type { ISubscription } from '../types/index.js';

interface Props {
  subscription: ISubscription;
  onViewPlans: () => void;
}

function titleFor(subscription: ISubscription): string {
  if (subscription.estado !== 'vencida' || !subscription.vigenciaHasta) return 'Aún no tienes un plan';
  const name = subscription.planName ? ` ${subscription.planName}` : '';
  return `Tu plan${name} venció el ${formatDate(subscription.vigenciaHasta)}`;
}

/** No plan or expired plan: one clear next step, «Ver planes». */
export function BillingEmptyState({ subscription, onViewPlans }: Props): React.ReactElement {
  const expired = subscription.estado === 'vencida';
  return (
    <Card className="flex flex-col items-center gap-3 rounded-2xl px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <CreditCard className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-semibold tracking-tight text-foreground">{titleFor(subscription)}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        {expired
          ? 'Renuévalo o elige otro para seguir usando SofiApp.'
          : 'Elige un plan para activar tu cuenta.'}
      </p>
      <Button onClick={onViewPlans} className="mt-1 active:scale-[0.98]">
        Ver planes
      </Button>
    </Card>
  );
}
