import { Clock, CreditCard, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PERIOD_LABEL, formatDate, formatDateTime } from '../../lib/format.js';
import type { RenewalNotice } from '../../lib/auto-renew.js';

interface Props {
  notices: RenewalNotice[];
  /** «Pagar ahora»: purchase modal with the current plan and period. */
  onPay: () => void;
  onViewPlans: () => void;
  onChangeCard: () => void;
}

const date = (iso: string | null): string => (iso ? formatDate(iso) : 'que venza tu plan');

function NoticeAlert({ notice, onPay, onViewPlans, onChangeCard }: Omit<Props, 'notices'> & { notice: RenewalNotice }): React.ReactElement {
  switch (notice.kind) {
    case 'issue': {
      const text =
        notice.code === 'price_missing'
          ? `Tu plan ya no tiene precio para el periodo ${notice.period ? PERIOD_LABEL[notice.period] : 'contratado'}. Elige un plan o periodo y paga a mano antes del ${date(notice.validUntil)}`
          : `Tu plan ya no está disponible. Elige otro plan y paga a mano antes del ${date(notice.validUntil)}`;
      return (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <AlertTitle>No podemos renovar tu plan solos</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{text}</p>
            <Button size="sm" variant="outline" onClick={onViewPlans}>
              Ver planes
            </Button>
          </AlertDescription>
        </Alert>
      );
    }
    case 'failed':
      return (
        <Alert variant="destructive">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <AlertTitle>El cobro automático falló</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>
              {notice.retryAt
                ? `No pudimos cobrar tu renovación. Lo intentaremos de nuevo el ${formatDateTime(notice.retryAt)}`
                : `No pudimos cobrar tu renovación. Paga a mano antes del ${date(notice.validUntil)} para no perder el acceso`}
            </p>
            <Button size="sm" variant="outline" onClick={onPay}>
              Pagar ahora
            </Button>
          </AlertDescription>
        </Alert>
      );
    case 'in-progress':
      return (
        <Alert>
          <Clock className="size-4" aria-hidden="true" />
          <AlertTitle>Cobro en curso</AlertTitle>
          <AlertDescription>
            Estamos procesando el cobro automático de tu plan. Puede tardar unos minutos
          </AlertDescription>
        </Alert>
      );
    case 'card-expiring':
      return (
        <Alert variant="warning">
          <CreditCard className="size-4" aria-hidden="true" />
          <AlertTitle>Tu tarjeta está por vencer</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>Tu tarjeta vence antes del próximo cobro. Cámbiala para no interrumpir la renovación</p>
            <Button size="sm" variant="outline" onClick={onChangeCard}>
              Cambiar tarjeta
            </Button>
          </AlertDescription>
        </Alert>
      );
  }
}

export function RenewalNotices({ notices, ...actions }: Props): React.ReactElement | null {
  if (notices.length === 0) return null;
  return (
    <div className="space-y-3">
      {notices.map((notice) => (
        <NoticeAlert key={notice.kind} notice={notice} {...actions} />
      ))}
    </div>
  );
}
