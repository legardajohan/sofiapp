import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, PlugZap, Sparkles, UserCheck, UserX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { useInboxStore } from '@/features/inbox/useInboxStore';
import { useMarkAllNotificationsRead, useMarkNotificationRead } from '../hooks/useMarkNotificationRead.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useUnreadCount } from '../hooks/useUnreadCount.js';
import { formatRelativeTime } from '@sofiapp/core';
import type { NotificationDTO, NotificationType } from '@sofiapp/shared/notifications';
import {
  useAvisosActivos,
  useRecordatoriosActivos,
} from '@/features/organizador/hooks/useOrganizador';
import { RecordatorioCard } from '@/features/organizador/components/RecordatorioCard';

/**
 * Recordatorios vencidos que cuentan en la campana (HU-PDF-02): solo con el Organizador encendido.
 * No son documentos `notifications`: no se «leen», se cierran o se posponen.
 */
function useConteoRecordatorios(): number | undefined {
  const habilitado = useAvisosActivos();
  const { data } = useRecordatoriosActivos();
  if (!habilitado) return 0;
  return data?.total;
}

// Mismo vocabulario de íconos que los filtros de la bandeja (nav-config.ts): Sparkles es Sofi,
// UserCheck es "asignado a un admin".
const ICONO_TIPO: Record<NotificationType, typeof Sparkles> = {
  handoff: Sparkles,
  assignment: UserCheck,
  account_deletion_request: UserX,
  channel_connection: PlugZap,
};

const RING_MS = 700;

/**
 * Disparador de la campana (HU-NOTIF-01). Va dentro de un `<Popover>` que arma el padre, junto al
 * usuario en el footer del sidebar. Con notificaciones sin leer cambia de estado: ícono `BellRing`,
 * color primario y contador; y al llegar una nueva (el contador sube) se sacude una vez.
 */
export function NotificationBellButton(): React.ReactElement {
  const { data: unreadNotif } = useUnreadCount();
  const recordatorios = useConteoRecordatorios();
  // El contador suma lo que pide atención: notificaciones sin leer + recordatorios sin gestionar.
  const unreadData =
    unreadNotif === undefined && recordatorios === undefined
      ? undefined
      : (unreadNotif ?? 0) + (recordatorios ?? 0);
  const unreadCount = unreadData ?? 0;
  const [ringing, setRinging] = useState(false);
  // `undefined` hasta la primera lectura: el valor con el que carga la página no cuenta como "nueva".
  const previous = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (unreadData === undefined) return;
    const before = previous.current;
    previous.current = unreadData;
    if (before === undefined || unreadData <= before) return;
    setRinging(true);
    const timer = window.setTimeout(() => setRinging(false), RING_MS);
    return () => window.clearTimeout(timer);
  }, [unreadData]);

  const hasUnread = unreadCount > 0;
  const Icono = hasUnread ? BellRing : Bell;
  // Dos contadores, dos colores: rojo para notificaciones sin leer (lo de siempre) y naranja para
  // los pendientes del Organizador. Un pendiente pide atención, no es una alerta de error.
  const notif = unreadNotif ?? 0;
  const pendientes = recordatorios ?? 0;
  const etiqueta = [
    notif > 0 ? `${notif} sin leer` : null,
    pendientes > 0 ? `${pendientes} ${pendientes === 1 ? 'pendiente' : 'pendientes'}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <PopoverTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={hasUnread ? `Notificaciones, ${etiqueta}` : 'Notificaciones'}
        className={cn(
          'relative h-9 w-9 shrink-0 transition-[transform,color] duration-150 ease-out active:scale-95',
          // Solo pendientes → la campana se tiñe de naranja; con notificaciones sin leer, primario.
          notif > 0 ? 'text-primary' : pendientes > 0 && 'text-warning',
        )}
      >
        <Icono className={cn('h-[1.2rem] w-[1.2rem]', ringing && 'bell-ring')} />
        {notif > 0 && (
          <Badge
            variant="destructive"
            className="absolute -right-0.5 -top-0.5 h-4 min-w-4 justify-center rounded-full px-1 text-[10px] leading-none tabular-nums"
          >
            {notif > 9 ? '9+' : notif}
          </Badge>
        )}
        {pendientes > 0 && (
          <Badge
            className={cn(
              'absolute -right-0.5 h-4 min-w-4 justify-center rounded-full border-transparent bg-warning px-1 text-[10px] leading-none tabular-nums text-warning-foreground shadow-none hover:bg-warning',
              // Si ya está el rojo arriba, el naranja baja a la esquina inferior para no taparse.
              notif > 0 ? '-bottom-0.5' : '-top-0.5',
            )}
          >
            {pendientes > 9 ? '9+' : pendientes}
          </Badge>
        )}
      </Button>
    </PopoverTrigger>
  );
}

/** Contenido del panel. `onNavigate` cierra el popover del padre al abrir una conversación. */
export function NotificationPanel({ onNavigate }: { onNavigate: () => void }): React.ReactElement {
  const navigate = useNavigate();
  const setActiveId = useInboxStore((s) => s.setActiveId);

  const { data: unreadCount = 0 } = useUnreadCount();
  const { data: bandeja, isLoading } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const notificaciones = bandeja?.data ?? [];
  const avisosActivos = useAvisosActivos();
  const { data: activos } = useRecordatoriosActivos();
  const recordatorios = avisosActivos ? (activos?.items ?? []) : [];

  function abrir(n: NotificationDTO): void {
    if (!n.leidaAt) markRead.mutate(n.id);
    onNavigate();
    // MOB-05: a deletion request is resolved in Users, not in a conversation.
    if (n.tipo === 'channel_connection') {
      navigate('/settings/channels/whatsapp');
      return;
    }
    if (n.conversacionId === null) {
      navigate('/settings/users');
      return;
    }
    navigate('/inbox');
    setActiveId(n.conversacionId);
  }

  return (
    <>
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-sm font-medium">Notificaciones</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-auto px-2 py-1 text-xs"
          disabled={unreadCount === 0 || markAllRead.isPending}
          onClick={() => markAllRead.mutate()}
        >
          Marcar todas como leídas
        </Button>
      </div>
      <Separator />
      <ScrollArea className="h-80">
        {recordatorios.length > 0 && (
          <section aria-label="Recordatorios" className="border-b border-warning/15 bg-warning-subtle/50">
            <p className="px-4 pb-1 pt-3 text-xs font-medium text-warning">
              Recordatorios ({activos?.total ?? recordatorios.length})
            </p>
            {recordatorios.map((r) => (
              <div key={r.id} className="border-b border-warning/15 last:border-b-0">
                <RecordatorioCard recordatorio={r} compacta onAccion={onNavigate} />
              </div>
            ))}
          </section>
        )}
        {isLoading ? (
          <div className="px-4 py-6 text-center text-sm text-muted-foreground">Cargando…</div>
        ) : notificaciones.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-muted-foreground">
            Todavía no tienes notificaciones. Aquí aparecerán las conversaciones que Sofi te
            transfiera o que te reasigne un compañero.
          </div>
        ) : (
          notificaciones.map((n) => {
            const Icono = ICONO_TIPO[n.tipo] ?? Bell; // a type newer than this build must not break the panel
            const sinLeer = !n.leidaAt;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => abrir(n)}
                className={cn(
                  'flex w-full items-start gap-3 border-b px-4 py-3 text-left transition-colors hover:bg-accent',
                  sinLeer && 'bg-accent/40',
                )}
              >
                <Icono
                  className={cn('mt-0.5 h-4 w-4 shrink-0', sinLeer ? 'text-primary' : 'text-muted-foreground')}
                />
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate text-sm', sinLeer && 'font-medium')}>{n.mensaje}</p>
                  <p className="truncate text-xs text-muted-foreground">{n.clienteResumen}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatRelativeTime(n.createdAt)}</p>
                </div>
                {sinLeer && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />}
              </button>
            );
          })
        )}
      </ScrollArea>
    </>
  );
}
