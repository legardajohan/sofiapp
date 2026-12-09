import { Link } from 'react-router-dom';
import { ReceiptText } from 'lucide-react';
import { KpiCell } from '@/components/charts/KpiCell';
import { cn } from '@/lib/utils';
import { formatCop } from '../../billing/lib/format.js';
import { formatAgeHours } from '../lib/revenue-format.js';
import type { RevenueOverview } from '../types/index.js';

interface Props {
  pendingInvoices: RevenueOverview['pendingInvoices'];
}

/** Fourth cell of the strip: DIAN invoices still waiting to be issued (aggregates only). */
export function PendingInvoicesSummary({ pendingInvoices }: Props): React.ReactElement {
  const { count, totalAmountCop, oldestAgeHours, byAge } = pendingInvoices;
  const stale = byAge.over72h > 0;
  return (
    <KpiCell
      icon={ReceiptText}
      label="Facturas por emitir"
      value={count}
      valueClassName={cn(stale && 'text-destructive')}
      detail={
        count === 0
          ? 'Todas las facturas están emitidas'
          : `${formatCop(totalAmountCop)} · la más antigua, ${formatAgeHours(oldestAgeHours ?? 0)}`
      }
    >
      {count > 0 && (
        <span className="text-xs text-muted-foreground">
          Menos de 24 h: {byAge.under24h} · 24 a 72 h: {byAge.from24hTo72h} · Más de 72 h: {byAge.over72h}
        </span>
      )}
      <Link
        to="/admin/invoices"
        className="mt-1 w-fit rounded-sm text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Ir a Facturas DIAN
      </Link>
    </KpiCell>
  );
}
