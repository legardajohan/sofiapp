import { Info, RefreshCw, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useEstadoIntegracion } from '../hooks/useEstadoIntegracion.js';
import { IntegrationStatusCard } from '../components/IntegrationStatusCard.js';
import { KeyStatusList } from '../components/KeyStatusList.js';
import { WebhookUrlField } from '../components/WebhookUrlField.js';

/** Integración de pagos (HU-BILL-01). Solo superadmin: la guarda vive en `AdminRoutes`. */
export function AdminBillingPage(): React.ReactElement {
  const { data, isPending, isError, refetch, isFetching } = useEstadoIntegracion();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Integración de pagos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Estado de la conexión con la pasarela. Las llaves no se editan desde aquí.
        </p>
      </header>

      {isPending && (
        <div className="space-y-4" aria-busy="true" aria-label="Cargando la integración">
          <Skeleton className="h-52 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}

      {isError && (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>No pudimos cargar la integración</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Revisa tu conexión y vuelve a intentarlo.
            <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
              <RefreshCw className="size-3.5" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {data && (
        <>
          {data.proveedor === 'stub' && (
            <Alert>
              <Info className="size-4" />
              <AlertTitle>Modo simulado</AlertTitle>
              <AlertDescription>
                La plataforma no está conectada a Wompi: los pagos no se cobran de verdad. Para conectarla,
                configura <code className="font-mono text-xs">PAYMENTS_PROVIDER=wompi</code> y las llaves en el
                servidor.
              </AlertDescription>
            </Alert>
          )}
          <IntegrationStatusCard estado={data} />
          <KeyStatusList llaves={data.llaves} proveedor={data.proveedor} />
          <WebhookUrlField urlEventos={data.urlEventos} />
        </>
      )}
    </div>
  );
}
