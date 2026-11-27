import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ETIQUETA_PERIODO, formatCop, formatFecha } from '../lib/formato.js';
import type { EstadoPago, IPagosPaginados } from '../types/index.js';

const ESTADO: Record<EstadoPago, { texto: string; variante: 'success' | 'destructive' | 'secondary' | 'outline' }> = {
  PENDIENTE: { texto: 'Pendiente', variante: 'outline' },
  APROBADO: { texto: 'Aprobado', variante: 'success' },
  RECHAZADO: { texto: 'Rechazado', variante: 'destructive' },
  ANULADO: { texto: 'Anulado', variante: 'secondary' },
  ERROR: { texto: 'Con error', variante: 'destructive' },
  EXPIRADO: { texto: 'Expirado', variante: 'secondary' },
};

interface Props {
  datos: IPagosPaginados | undefined;
  cargando: boolean;
  page: number;
  onPage: (page: number) => void;
}

/** Historial de pagos del tenant. Fechas en la zona de Bogotá. */
export function PaymentHistoryTable({ datos, cargando, page, onPage }: Props): React.ReactElement {
  if (cargando && !datos) return <Skeleton className="h-32 w-full" aria-label="Cargando el historial" />;
  if (!datos || datos.data.length === 0) {
    return <p className="text-sm text-muted-foreground">Aún no tienes pagos. Aparecerán aquí cuando inicies el primero.</p>;
  }
  const paginas = Math.max(1, Math.ceil(datos.total / datos.limit));
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Periodo</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {datos.data.map((p) => {
              const e = ESTADO[p.estado];
              return (
                <TableRow key={p.reference}>
                  <TableCell className="whitespace-nowrap">{formatFecha(p.createdAt)}</TableCell>
                  <TableCell>{p.plan.nombre}</TableCell>
                  <TableCell>{ETIQUETA_PERIODO[p.periodo]}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCop(p.totalCop)}</TableCell>
                  <TableCell>
                    <Badge variant={e.variante}>{e.texto}</Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {paginas > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Página {page} de {paginas}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={page >= paginas} onClick={() => onPage(page + 1)}>
              Siguiente
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
