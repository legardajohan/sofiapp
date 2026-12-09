import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PERIOD_LABEL, formatCop, formatDate } from '../lib/format.js';
import { invoiceFileUrl } from '../lib/invoice-download.js';
import type { EstadoPago, IInvoiceSummary, IPaginatedPayments } from '../types/index.js';

// Keys are the legacy payment states (HT-PAY-04); values are the user-facing labels.
const STATUS: Record<EstadoPago, { text: string; variant: 'success' | 'destructive' | 'secondary' | 'outline' }> = {
  PENDIENTE: { text: 'Pendiente', variant: 'outline' },
  APROBADO: { text: 'Aprobado', variant: 'success' },
  RECHAZADO: { text: 'Rechazado', variant: 'destructive' },
  ANULADO: { text: 'Anulado', variant: 'secondary' },
  ERROR: { text: 'Con error', variant: 'destructive' },
  EXPIRADO: { text: 'Expirado', variant: 'secondary' },
};

/** Invoice cell (HU-BILL-07): waiting, ready to download, or nothing. */
function InvoiceCell({ invoice }: { invoice: IInvoiceSummary | null }): React.ReactElement {
  if (!invoice) return <span className="text-muted-foreground">—</span>;
  if (invoice.status === 'pending_issue') {
    return (
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline" tabIndex={0}>
              En emisión
            </Badge>
          </TooltipTrigger>
          <TooltipContent>La emitimos en el portal de la DIAN; aparecerá aquí cuando esté lista.</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <span className="font-medium tabular-nums">{invoice.number}</span>
      {(['pdf', 'xml'] as const).map((kind) => (
        <Button key={kind} variant="outline" size="sm" asChild>
          <a
            href={invoiceFileUrl(invoice.id, kind)}
            download
            aria-label={`Descargar ${kind.toUpperCase()} de la factura ${invoice.number ?? ''}`}
          >
            {kind.toUpperCase()}
          </a>
        </Button>
      ))}
    </div>
  );
}

interface Props {
  data: IPaginatedPayments | undefined;
  loading: boolean;
  page: number;
  onPage: (page: number) => void;
}

/** Tenant payment history. Dates in the Bogotá time zone. */
export function PaymentHistoryTable({ data, loading, page, onPage }: Props): React.ReactElement {
  if (loading && !data) return <Skeleton className="h-32 w-full" aria-label="Cargando el historial" />;
  if (!data || data.data.length === 0) {
    return <p className="text-sm text-muted-foreground">Aún no tienes pagos. Aparecerán aquí cuando inicies el primero.</p>;
  }
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Periodo</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Factura</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((p) => {
              const status = STATUS[p.status];
              return (
                <TableRow key={p.reference}>
                  <TableCell className="whitespace-nowrap">{formatDate(p.createdAt)}</TableCell>
                  <TableCell>
                    <span>{p.plan.name}</span>
                    {p.origin === 'renewal' && (
                      <Badge variant="outline" className="ml-2 whitespace-nowrap">
                        Cobro automático
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>{PERIOD_LABEL[p.period]}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCop(p.totalCop)}</TableCell>
                  <TableCell>
                    <Badge variant={status.variant}>{status.text}</Badge>
                  </TableCell>
                  <TableCell>
                    <InvoiceCell invoice={p.invoice} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Página {page} de {pages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
              Siguiente
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
