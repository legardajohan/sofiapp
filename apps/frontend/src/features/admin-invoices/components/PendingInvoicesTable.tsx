import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCop, formatDate } from '../../billing/lib/format.js';
import { formatAge } from '../lib/age.js';
import type { IAdminInvoiceListItem, IPaginatedAdminInvoices } from '../types/index.js';

interface Props {
  data: IPaginatedAdminInvoices | undefined;
  loading: boolean;
  error: boolean;
  page: number;
  onPage: (page: number) => void;
  onRetry: () => void;
  onSelect: (invoice: IAdminInvoiceListItem) => void;
}

/** Superadmin queue of invoices waiting for the DIAN portal, oldest first (the backend orders it). */
export function PendingInvoicesTable({
  data,
  loading,
  error,
  page,
  onPage,
  onRetry,
  onSelect,
}: Props): React.ReactElement {
  if (loading && !data) {
    return <Skeleton className="h-40 w-full" aria-label="Cargando las facturas" />;
  }
  if (error && !data) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/50 p-4 text-sm">
        <p className="text-destructive">No se pudieron cargar las facturas por emitir.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  }
  if (!data || data.data.length === 0) {
    return <p className="text-sm text-muted-foreground">No hay facturas por emitir.</p>;
  }

  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Empresa</TableHead>
              <TableHead>Adquiriente</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Creada</TableHead>
              <TableHead>Antigüedad</TableHead>
              <TableHead className="w-24 text-right">
                <span className="sr-only">Acciones</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((inv) => (
              <TableRow key={inv.id}>
                <TableCell className="font-medium">{inv.tenantName}</TableCell>
                <TableCell>
                  {inv.buyerLegalName ?? <span className="text-muted-foreground">Sin datos fiscales</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatCop(inv.totalAmount)}</TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(inv.createdAt)}</TableCell>
                <TableCell className="whitespace-nowrap">{formatAge(inv.ageHours)}</TableCell>
                <TableCell className="text-right">
                  <Button variant="outline" size="sm" onClick={() => onSelect(inv)}>
                    Emitir
                    <span className="sr-only"> factura de {inv.tenantName}</span>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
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
