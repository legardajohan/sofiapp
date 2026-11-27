import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ETIQUETA_PERIODO, formatFecha } from '../lib/formato.js';
import type { ISuscripcion } from '../types/index.js';

const ESTADO: Record<ISuscripcion['estado'], { texto: string; variante: 'success' | 'destructive' | 'secondary' }> = {
  activa: { texto: 'Activa', variante: 'success' },
  vencida: { texto: 'Vencida', variante: 'destructive' },
  sin_plan: { texto: 'Sin plan', variante: 'secondary' },
};

function Detalle({ s }: { s: ISuscripcion }): React.ReactElement {
  if (s.estado === 'sin_plan') {
    return <p className="text-sm text-muted-foreground">Elige un plan para activar tu cuenta.</p>;
  }
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{s.planNombre ?? 'Plan contratado'}</span>
      {s.periodo && <span>· {ETIQUETA_PERIODO[s.periodo]}</span>}
      {s.vigenciaHasta && (
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="size-3.5" aria-hidden="true" />
          {s.estado === 'vencida' ? 'Venció el' : 'Vigente hasta el'} {formatFecha(s.vigenciaHasta)}
        </span>
      )}
    </p>
  );
}

/** Estado actual de la suscripción: una sola línea, sin tarjeta anidada. */
export function SubscriptionSummaryCard({ suscripcion }: { suscripcion: ISuscripcion | undefined }): React.ReactElement {
  if (!suscripcion) return <Skeleton className="h-16 w-full" aria-label="Cargando la suscripción" />;
  const e = ESTADO[suscripcion.estado];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
      <div className="space-y-1">
        <h2 className="text-sm font-medium text-foreground">Tu suscripción</h2>
        <Detalle s={suscripcion} />
      </div>
      <Badge variant={e.variante}>{e.texto}</Badge>
    </div>
  );
}
