import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FiscalProfileForm } from '../components/FiscalProfileForm.js';
import { LegalAcceptance } from '../components/LegalAcceptance.js';
import { CheckoutSummary } from '../components/CheckoutSummary.js';
import { PaymentHistoryTable } from '../components/PaymentHistoryTable.js';
import { PeriodToggle } from '../components/PeriodToggle.js';
import { PlanOptionCard } from '../components/PlanOptionCard.js';
import { SubscriptionSummaryCard } from '../components/SubscriptionSummaryCard.js';
import {
  useCrearIntento,
  useGuardarPerfilFiscal,
  usePagos,
  usePerfilFiscal,
  usePlanesPagables,
  useSuscripcion,
  useTerminos,
} from '../hooks/useBilling.js';
import { ETIQUETA_PERIODO } from '../lib/formato.js';
import { abrirCheckout } from '../lib/wompi-widget.js';
import { todasAceptadas, useCheckoutStore } from '../useCheckoutStore.js';
import type { PeriodoCobro } from '../types/index.js';

const ORDEN_PERIODOS = Object.keys(ETIQUETA_PERIODO) as PeriodoCobro[];

function Seccion({
  numero,
  titulo,
  descripcion,
  children,
}: {
  numero: number;
  titulo: string;
  descripcion?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const id = `seccion-${numero}`;
  return (
    <section aria-labelledby={id} className="space-y-4">
      <header className="flex items-start gap-3">
        {/* Es una secuencia real (plan → datos → aceptaciones): el número aporta orden. */}
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
        >
          {numero}
        </span>
        <div>
          <h2 id={id} className="text-base font-semibold text-foreground">
            {titulo}
          </h2>
          {descripcion && <p className="text-sm text-muted-foreground">{descripcion}</p>}
        </div>
      </header>
      <div className="sm:pl-9">{children}</div>
    </section>
  );
}

/**
 * Facturación del usuario principal (HU-BILL-02): plan y periodo → datos fiscales → aceptaciones →
 * pago en el Widget de Wompi. El monto NUNCA sale de aquí: el backend lo toma del plan.
 */
export function BillingPage(): React.ReactElement {
  const navigate = useNavigate();
  const suscripcion = useSuscripcion();
  const planes = usePlanesPagables();
  const perfil = usePerfilFiscal();
  const terminos = useTerminos();
  const guardarPerfil = useGuardarPerfilFiscal();
  const crearIntento = useCrearIntento();
  const [paginaPagos, setPaginaPagos] = useState(1);
  const pagos = usePagos(paginaPagos);

  const { planId, periodo, aceptaciones, elegirPlan, elegirPeriodo, reiniciarAceptaciones } = useCheckoutStore();

  const disponibles = useMemo<PeriodoCobro[]>(() => {
    const lista = planes.data ?? [];
    return ORDEN_PERIODOS.filter((p) => lista.some((pl) => pl.precios[p]));
  }, [planes.data]);

  // El periodo elegido debe existir; si no (o aún no hay ninguno), se toma el primero disponible.
  useEffect(() => {
    if (disponibles.length === 0) return;
    if (!periodo || !disponibles.includes(periodo)) elegirPeriodo(disponibles[0] as PeriodoCobro);
  }, [disponibles, periodo, elegirPeriodo]);

  const planesDelPeriodo = useMemo(
    () => (periodo ? (planes.data ?? []).filter((p) => p.precios[periodo]) : []),
    [planes.data, periodo],
  );
  const planElegido = planesDelPeriodo.find((p) => p.id === planId) ?? null;

  const pendientes: string[] = [];
  if (!planElegido) pendientes.push('elegir un plan');
  if (!perfil.data?.completo) pendientes.push('guardar tus datos de facturación');
  if (!todasAceptadas(aceptaciones)) pendientes.push('aceptar los términos');

  const pagar = (): void => {
    if (!planElegido || !periodo || !terminos.data) return;
    const sofi = (tipo: 'terminos' | 'privacidad'): string =>
      terminos.data.sofiapp.find((d) => d.tipo === tipo)?.version ?? '';
    crearIntento.mutate(
      {
        planId: planElegido.id,
        periodo,
        aceptaciones: {
          tokenAceptacionWompi: terminos.data.wompi.aceptacion.token,
          tokenDatosPersonalesWompi: terminos.data.wompi.datosPersonales.token,
          versionTerminosSofi: sofi('terminos'),
          versionPoliticaDatos: sofi('privacidad'),
        },
      },
      {
        onSuccess: (datos) => {
          abrirCheckout(datos, (ref) => navigate(`/settings/facturacion/retorno?ref=${encodeURIComponent(ref)}`)).catch(
            () => toast.error('No pudimos abrir la ventana de pago. Revisa tu conexión e intenta de nuevo.'),
          );
        },
        onError: (error) => {
          // 409 por términos vencidos: hay que volver a aceptarlos (los tokens ya se refrescaron).
          if (axios.isAxiosError(error) && error.response?.status === 409) reiniciarAceptaciones();
        },
      },
    );
  };

  const errorDeCarga = planes.isError || perfil.isError || terminos.isError || suscripcion.isError;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Facturación</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Elige tu plan, deja tus datos de facturación y paga con tarjeta, PSE o Nequi.
        </p>
      </header>

      <SubscriptionSummaryCard suscripcion={suscripcion.data} />

      {errorDeCarga && (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" />
          <AlertTitle>No pudimos cargar toda la información</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Revisa tu conexión y vuelve a intentarlo.
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void planes.refetch();
                void perfil.refetch();
                void terminos.refetch();
                void suscripcion.refetch();
              }}
            >
              <RefreshCw className="size-3.5" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-10">
          <Seccion numero={1} titulo="Plan y periodo" descripcion="Pagar por más meses baja el costo mensual.">
            {planes.isPending ? (
              <Skeleton className="h-48 w-full" aria-label="Cargando los planes" />
            ) : planesDelPeriodo.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Por ahora no hay planes disponibles para pagar en línea. Escríbenos y activamos tu cuenta.
              </p>
            ) : (
              <div className="space-y-4">
                <PeriodToggle disponibles={disponibles} valor={periodo} onChange={elegirPeriodo} />
                <div
                  role="radiogroup"
                  aria-label="Plan"
                  className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]"
                >
                  {periodo &&
                    planesDelPeriodo.map((plan) => (
                      <PlanOptionCard
                        key={plan.id}
                        plan={plan}
                        periodo={periodo}
                        seleccionado={plan.id === planElegido?.id}
                        onSelect={() => elegirPlan(plan.id)}
                      />
                    ))}
                </div>
              </div>
            )}
          </Seccion>

          <Seccion
            numero={2}
            titulo="Datos de facturación"
            descripcion="Con estos datos se emite tu factura electrónica. Los puedes editar cuando quieras."
          >
            {perfil.data ? (
              <FiscalProfileForm
                key={perfil.data.perfil.actualizadoEn ?? 'nuevo'}
                estado={perfil.data}
                guardando={guardarPerfil.isPending}
                onGuardar={(p) => guardarPerfil.mutate(p)}
              />
            ) : (
              <Skeleton className="h-72 w-full" aria-label="Cargando tus datos" />
            )}
          </Seccion>

          <Seccion numero={3} titulo="Aceptaciones" descripcion="Necesitamos las cuatro para poder cobrar.">
            <LegalAcceptance terminos={terminos.data} />
          </Seccion>
        </div>

        <div className="lg:sticky lg:top-6">
          <CheckoutSummary
            plan={planElegido}
            periodo={periodo}
            pendientes={pendientes}
            pagando={crearIntento.isPending}
            onPagar={pagar}
          />
        </div>
      </div>

      <section aria-labelledby="historial-pagos" className="space-y-3 border-t pt-6">
        <h2 id="historial-pagos" className="text-base font-semibold text-foreground">
          Historial de pagos
        </h2>
        <PaymentHistoryTable datos={pagos.data} cargando={pagos.isPending} page={paginaPagos} onPage={setPaginaPagos} />
      </section>
    </div>
  );
}
