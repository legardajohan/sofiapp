import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2, TriangleAlert, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SLOW_THRESHOLD_MS, useAttemptStatus } from '../hooks/useBilling.js';
import { useUnlockAfterPayment } from '../hooks/useUnlockAfterPayment.js';
import { PendingReactivationNotice } from '../components/PendingReactivationNotice.js';
import { PERIOD_LABEL, formatCop } from '../lib/format.js';
import type { EstadoPago, IAttemptStatus } from '../types/index.js';

const REFERENCE_PATTERN = /^SOFI-[A-Z2-7]{24}$/;

interface StatusView {
  icon: React.ReactElement;
  title: string;
  text: string;
}

const ICON = 'size-10';

function viewFor(status: EstadoPago, slow: boolean, pendingReactivation: boolean): StatusView {
  switch (status) {
    case 'APROBADO':
      return {
        icon: <CheckCircle2 className={`${ICON} text-success`} aria-hidden="true" />,
        title: pendingReactivation ? 'Pago recibido' : 'Pago aprobado',
        // With a suspended tenant the note below says what to do; the line would repeat it.
        text: pendingReactivation ? '' : 'Tu plan ya está activo.',
      };
    case 'RECHAZADO':
    case 'ERROR':
      return {
        icon: <XCircle className={`${ICON} text-destructive`} aria-hidden="true" />,
        title: status === 'ERROR' ? 'No pudimos procesar el pago' : 'El pago fue rechazado',
        text: 'No se hizo ningún cobro. Puedes intentarlo de nuevo con el mismo u otro medio de pago.',
      };
    case 'ANULADO':
      return {
        icon: <XCircle className={`${ICON} text-muted-foreground`} aria-hidden="true" />,
        title: 'El pago fue anulado',
        text: 'La transacción se anuló. Si ves un cobro en tu cuenta, escríbenos con tu referencia.',
      };
    case 'EXPIRADO':
      return {
        icon: <Clock className={`${ICON} text-muted-foreground`} aria-hidden="true" />,
        title: 'El pago expiró',
        text: 'Pasó el tiempo para completar el pago. Inicia uno nuevo cuando quieras.',
      };
    default:
      return {
        icon: <Loader2 className={`${ICON} animate-spin text-primary motion-reduce:animate-none`} aria-hidden="true" />,
        title: slow ? 'Seguimos verificando tu pago' : 'Verificando tu pago',
        text: slow
          ? 'Tu banco está tardando más de lo normal. Puedes salir de esta pantalla: te avisaremos cuando se confirme.'
          : 'Esto toma unos segundos. No cierres esta ventana.',
      };
  }
}

function Details({ attempt }: { attempt: IAttemptStatus }): React.ReactElement {
  return (
    <dl className="w-full space-y-1.5 rounded-lg border bg-card p-4 text-sm">
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Plan</dt>
        <dd className="text-foreground">
          {attempt.plan.name} · {PERIOD_LABEL[attempt.period]}
        </dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Total</dt>
        <dd className="tabular-nums text-foreground">{formatCop(attempt.totalCop)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Referencia</dt>
        <dd className="break-all font-mono text-xs text-foreground">{attempt.reference}</dd>
      </div>
    </dl>
  );
}

/**
 * Wompi return page. It decides NOTHING from the URL: the reference only serves to ask the backend
 * for the real status, which comes from the stored payment and the gateway query.
 */
export function BillingReturnPage(): React.ReactElement {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const raw = params.get('ref');
  const ref = raw && REFERENCE_PATTERN.test(raw) ? raw : null;

  const startedAt = useRef(Date.now());
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), SLOW_THRESHOLD_MS);
    return () => window.clearTimeout(t);
  }, []);

  const { data, isError, refetch } = useAttemptStatus(ref, startedAt.current);
  useUnlockAfterPayment(data);

  let body: React.ReactElement;
  if (!ref) {
    body = (
      <>
        <TriangleAlert className={`${ICON} text-warning`} aria-hidden="true" />
        <h1 className="text-xl font-semibold text-foreground">No encontramos tu pago</h1>
        <p className="text-sm text-muted-foreground">El enlace no trae una referencia válida. Revisa tu historial de pagos.</p>
        <Button asChild>
          <Link to="/settings/billing">Ir a facturación</Link>
        </Button>
      </>
    );
  } else if (isError && !data) {
    body = (
      <>
        <TriangleAlert className={`${ICON} text-warning`} aria-hidden="true" />
        <h1 className="text-xl font-semibold text-foreground">No pudimos consultar tu pago</h1>
        <p className="text-sm text-muted-foreground">Tu pago no se pierde. Revisa tu conexión y vuelve a consultar.</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Consultar de nuevo
        </Button>
      </>
    );
  } else {
    const view = viewFor(data?.status ?? 'PENDIENTE', slow, data?.pendingReactivation ?? false);
    const retryable = data?.status === 'RECHAZADO' || data?.status === 'ERROR';
    const terminal = !!data && data.status !== 'PENDIENTE';
    body = (
      <>
        {view.icon}
        <h1 className="text-xl font-semibold text-foreground">{view.title}</h1>
        {view.text && (
          <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
            {view.text}
          </p>
        )}
        {data?.pendingReactivation && <PendingReactivationNotice />}
        {data && <Details attempt={data} />}
        <div className="flex flex-wrap justify-center gap-2">
          {retryable && <Button onClick={() => navigate('/settings/billing?plans=open')}>Intentar de nuevo</Button>}
          {(terminal || slow) && (
            <Button variant={retryable ? 'outline' : 'default'} asChild>
              <Link to="/settings/billing">Volver a facturación</Link>
            </Button>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      {body}
    </div>
  );
}
