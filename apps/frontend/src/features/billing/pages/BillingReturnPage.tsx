import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2, TriangleAlert, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UMBRAL_LENTO_MS, useEstadoIntento } from '../hooks/useBilling.js';
import { ETIQUETA_PERIODO, formatCop } from '../lib/formato.js';
import type { EstadoPago, IIntentoEstado } from '../types/index.js';

const REFERENCIA = /^SOFI-[A-Z2-7]{24}$/;

interface Vista {
  icono: React.ReactElement;
  titulo: string;
  texto: string;
}

const ICONO = 'size-10';

function vistaDe(estado: EstadoPago, lento: boolean): Vista {
  switch (estado) {
    case 'APROBADO':
      return {
        icono: <CheckCircle2 className={`${ICONO} text-success`} aria-hidden="true" />,
        titulo: 'Pago aprobado',
        texto: 'Pago aprobado; tu plan se activará en breve.',
      };
    case 'RECHAZADO':
    case 'ERROR':
      return {
        icono: <XCircle className={`${ICONO} text-destructive`} aria-hidden="true" />,
        titulo: estado === 'ERROR' ? 'No pudimos procesar el pago' : 'El pago fue rechazado',
        texto: 'No se hizo ningún cobro. Puedes intentarlo de nuevo con el mismo u otro medio de pago.',
      };
    case 'ANULADO':
      return {
        icono: <XCircle className={`${ICONO} text-muted-foreground`} aria-hidden="true" />,
        titulo: 'El pago fue anulado',
        texto: 'La transacción se anuló. Si ves un cobro en tu cuenta, escríbenos con tu referencia.',
      };
    case 'EXPIRADO':
      return {
        icono: <Clock className={`${ICONO} text-muted-foreground`} aria-hidden="true" />,
        titulo: 'El pago expiró',
        texto: 'Pasó el tiempo para completar el pago. Inicia uno nuevo cuando quieras.',
      };
    default:
      return {
        icono: <Loader2 className={`${ICONO} animate-spin text-primary motion-reduce:animate-none`} aria-hidden="true" />,
        titulo: lento ? 'Seguimos verificando tu pago' : 'Verificando tu pago',
        texto: lento
          ? 'Tu banco está tardando más de lo normal. Puedes salir de esta pantalla: te avisaremos cuando se confirme.'
          : 'Esto toma unos segundos. No cierres esta ventana.',
      };
  }
}

function Detalle({ intento }: { intento: IIntentoEstado }): React.ReactElement {
  return (
    <dl className="w-full space-y-1.5 rounded-lg border bg-card p-4 text-sm">
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Plan</dt>
        <dd className="text-foreground">
          {intento.plan.nombre} · {ETIQUETA_PERIODO[intento.periodo]}
        </dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Total</dt>
        <dd className="tabular-nums text-foreground">{formatCop(intento.totalCop)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Referencia</dt>
        <dd className="break-all font-mono text-xs text-foreground">{intento.reference}</dd>
      </div>
    </dl>
  );
}

/**
 * Retorno de Wompi. NO decide nada con la URL: la referencia solo sirve para preguntarle al
 * backend el estado real, que sale del pago guardado y de la consulta a la pasarela.
 */
export function BillingReturnPage(): React.ReactElement {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const crudo = params.get('ref');
  const ref = crudo && REFERENCIA.test(crudo) ? crudo : null;

  const iniciadoEn = useRef(Date.now());
  const [lento, setLento] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setLento(true), UMBRAL_LENTO_MS);
    return () => window.clearTimeout(t);
  }, []);

  const { data, isError, refetch } = useEstadoIntento(ref, iniciadoEn.current);

  let cuerpo: React.ReactElement;
  if (!ref) {
    cuerpo = (
      <>
        <TriangleAlert className={`${ICONO} text-warning`} aria-hidden="true" />
        <h1 className="text-xl font-semibold text-foreground">No encontramos tu pago</h1>
        <p className="text-sm text-muted-foreground">El enlace no trae una referencia válida. Revisa tu historial de pagos.</p>
        <Button asChild>
          <Link to="/settings/facturacion">Ir a facturación</Link>
        </Button>
      </>
    );
  } else if (isError && !data) {
    cuerpo = (
      <>
        <TriangleAlert className={`${ICONO} text-warning`} aria-hidden="true" />
        <h1 className="text-xl font-semibold text-foreground">No pudimos consultar tu pago</h1>
        <p className="text-sm text-muted-foreground">Tu pago no se pierde. Revisa tu conexión y vuelve a consultar.</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Consultar de nuevo
        </Button>
      </>
    );
  } else {
    const v = vistaDe(data?.estado ?? 'PENDIENTE', lento);
    const reintentable = data?.estado === 'RECHAZADO' || data?.estado === 'ERROR';
    const terminal = !!data && data.estado !== 'PENDIENTE';
    cuerpo = (
      <>
        {v.icono}
        <h1 className="text-xl font-semibold text-foreground">{v.titulo}</h1>
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {v.texto}
        </p>
        {data && <Detalle intento={data} />}
        <div className="flex flex-wrap justify-center gap-2">
          {reintentable && (
            <Button onClick={() => navigate('/settings/facturacion')}>Intentar de nuevo</Button>
          )}
          {(terminal || lento) && (
            <Button variant={reintentable ? 'outline' : 'default'} asChild>
              <Link to="/settings/facturacion">Volver a facturación</Link>
            </Button>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      {cuerpo}
    </div>
  );
}
