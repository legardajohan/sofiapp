import { Loader2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { PERIOD_LABEL, formatCop, periodDurationText } from '../lib/format.js';
import type { ICatalogPlan, PeriodoCobro } from '../types/index.js';

interface Props {
  plan: ICatalogPlan | null;
  period: PeriodoCobro | null;
  /** What is still missing before paying, in form order. Empty = ready. */
  missing: string[];
  paying: boolean;
  onPay: () => void;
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

/** Order summary. The base / VAT / total breakdown comes as-is from the backend. */
export function CheckoutSummary({ plan, period, missing, paying, onPay }: Props): React.ReactElement {
  const price = plan && period ? plan.prices[period] : undefined;
  const ready = !!price && missing.length === 0;
  return (
    <aside aria-label="Resumen del pago" className="space-y-4 rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium text-foreground">Resumen</h2>
      {plan && period && price ? (
        <>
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
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Elige un plan para ver el total.</p>
      )}

      <Button className="w-full active:scale-[0.98]" size="lg" disabled={!ready || paying} onClick={onPay}>
        {paying ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
        {paying ? 'Abriendo el pago…' : 'Pagar'}
      </Button>

      {missing.length > 0 ? (
        <p className="text-xs text-muted-foreground">Para pagar falta: {missing.join(', ')}.</p>
      ) : (
        <p className="text-xs text-muted-foreground">Pagas en la ventana segura de Wompi, con tarjeta, PSE o Nequi.</p>
      )}
    </aside>
  );
}
