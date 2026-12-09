import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { RefreshControl } from '@/components/charts/RefreshControl';
import { useRevenueOverview } from '../hooks/useRevenueOverview.js';
import { RevenueKpiStrip } from '../components/RevenueKpiStrip.js';
import { TenantRenewalTabs } from '../components/TenantRenewalTabs.js';
import { formatMonthLabel } from '../lib/revenue-format.js';

/** Superadmin revenue panel (HU-SAAS-07). Only superadmin: the guard lives in `AdminRoutes`. */
export function AdminRevenuePage(): React.ReactElement {
  const { data, dataUpdatedAt, isFetching, isError, refetch } = useRevenueOverview();

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Ingresos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data ? `${formatMonthLabel(data.month.label)}, hora de Colombia` : 'Cuánto factura SofiApp al mes'}
          </p>
        </div>
        <RefreshControl
          onRefresh={() => void refetch()}
          isRefreshing={isFetching}
          updatedAt={data ? dataUpdatedAt : undefined}
        />
      </header>

      {isError && !data ? (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>No pudimos cargar los ingresos</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Revisa tu conexión y vuelve a intentarlo.
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="size-3.5" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <RevenueKpiStrip overview={data} />
          <TenantRenewalTabs overview={data} />
        </>
      )}
    </div>
  );
}
