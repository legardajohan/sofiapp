import { CircleDollarSign, HandCoins, Info, UserCheck } from 'lucide-react';
import { KpiCell, KpiStripCard, KpiStripSkeleton } from '@/components/charts/KpiCell';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatCop } from '../../billing/lib/format.js';
import { PendingInvoicesSummary } from './PendingInvoicesSummary.js';
import type { RevenueOverview } from '../types/index.js';

const COLUMNS = 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

interface Props {
  overview: RevenueOverview | undefined;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** MRR · month charges · manual activations · pending invoices, as one strip. */
export function RevenueKpiStrip({ overview }: Props): React.ReactElement {
  if (!overview) return <KpiStripSkeleton count={4} columns={COLUMNS} />;

  const { mrr, monthCharges, manualActivations, pendingInvoices } = overview;
  const { approved } = monthCharges;

  return (
    <KpiStripCard columns={COLUMNS}>
      <KpiCell
        icon={CircleDollarSign}
        label="MRR"
        accent
        value={formatCop(mrr.totalCop)}
        detail={`Sin IVA: ${formatCop(mrr.baseCop)} · ${plural(mrr.subscriptions, 'suscripción pagada', 'suscripciones pagadas')}`}
      >
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="flex w-fit items-center gap-1 rounded-sm text-xs text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Info aria-hidden="true" className="size-3" />
                Cómo se calcula
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              Último pago aprobado de cada suscripción pagada, dividido entre los meses de su periodo.
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </KpiCell>

      <KpiCell
        icon={HandCoins}
        label="Cobros del mes"
        value={formatCop(approved.amountCop)}
        detail={`${approved.count} aprobados · ${monthCharges.declined} rechazados · ${monthCharges.errored} con error`}
      >
        <span className="text-xs text-muted-foreground">
          Compras {approved.byOrigin.checkout.count} · Renovaciones {approved.byOrigin.renewal.count}
        </span>
      </KpiCell>

      <KpiCell
        icon={UserCheck}
        label="Activaciones manuales"
        value={manualActivations.active}
        detail={`${plural(manualActivations.active, 'empresa', 'empresas')} · No suman al MRR`}
      />

      <PendingInvoicesSummary pendingInvoices={pendingInvoices} />
    </KpiStripCard>
  );
}
