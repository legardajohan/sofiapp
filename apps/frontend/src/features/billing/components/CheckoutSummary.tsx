import { Loader2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ETIQUETA_PERIODO, formatCop, textoPeriodo } from '../lib/formato.js';
import type { IPlanCatalogo, PeriodoCobro } from '../types/index.js';

interface Props {
  plan: IPlanCatalogo | null;
  periodo: PeriodoCobro | null;
  /** Qué falta para poder pagar, en el orden del formulario. Vacío = listo. */
  pendientes: string[];
  pagando: boolean;
  onPagar: () => void;
}

function Linea({ etiqueta, valor, fuerte }: { etiqueta: string; valor: string; fuerte?: boolean }): React.ReactElement {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={fuerte ? 'text-sm font-medium text-foreground' : 'text-sm text-muted-foreground'}>{etiqueta}</dt>
      <dd className={fuerte ? 'text-xl font-semibold tabular-nums text-foreground' : 'text-sm tabular-nums text-foreground'}>
        {valor}
      </dd>
    </div>
  );
}

/** Resumen del pedido. El desglose base / IVA / total viene tal cual del backend. */
export function CheckoutSummary({ plan, periodo, pendientes, pagando, onPagar }: Props): React.ReactElement {
  const precio = plan && periodo ? plan.precios[periodo] : undefined;
  const listo = !!precio && pendientes.length === 0;
  return (
    <aside aria-label="Resumen del pago" className="space-y-4 rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium text-foreground">Resumen</h2>
      {plan && periodo && precio ? (
        <>
          <div>
            <p className="font-semibold text-foreground">{plan.nombre}</p>
            <p className="text-sm text-muted-foreground">
              {ETIQUETA_PERIODO[periodo]} · {textoPeriodo(periodo)}
            </p>
          </div>
          <Separator />
          <dl className="space-y-2">
            <Linea etiqueta="Base" valor={formatCop(precio.baseCop)} />
            <Linea etiqueta="IVA 19 %" valor={formatCop(precio.ivaCop)} />
          </dl>
          <Separator />
          <dl>
            <Linea etiqueta="Total a pagar" valor={formatCop(precio.totalCop)} fuerte />
          </dl>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Elige un plan para ver el total.</p>
      )}

      <Button className="w-full active:scale-[0.98]" size="lg" disabled={!listo || pagando} onClick={onPagar}>
        {pagando ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
        {pagando ? 'Abriendo el pago…' : 'Pagar'}
      </Button>

      {pendientes.length > 0 ? (
        <p className="text-xs text-muted-foreground">Para pagar falta: {pendientes.join(', ')}.</p>
      ) : (
        <p className="text-xs text-muted-foreground">Pagas en la ventana segura de Wompi, con tarjeta, PSE o Nequi.</p>
      )}
    </aside>
  );
}
