import { useState } from 'react';
import { InvoiceDetailSheet } from '../components/InvoiceDetailSheet.js';
import { PendingInvoicesTable } from '../components/PendingInvoicesTable.js';
import { usePendingInvoices } from '../hooks/useAdminInvoices.js';
import type { IAdminInvoiceListItem } from '../types/index.js';

/** Facturas DIAN por emitir (HU-BILL-07). Solo superadmin: la guarda vive en `AdminRoutes`. */
export function AdminInvoicesPage(): React.ReactElement {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<IAdminInvoiceListItem | null>(null);
  const { data, isPending, isError, refetch } = usePendingInvoices(page);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Facturas DIAN</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pagos aprobados cuya factura aún no se emite. Las más antiguas van primero.
        </p>
      </header>

      <PendingInvoicesTable
        data={data}
        loading={isPending}
        error={isError}
        page={page}
        onPage={setPage}
        onRetry={() => void refetch()}
        onSelect={setSelected}
      />

      <InvoiceDetailSheet
        selection={selected ? { tenantId: selected.tenantId, invoiceId: selected.id } : null}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
