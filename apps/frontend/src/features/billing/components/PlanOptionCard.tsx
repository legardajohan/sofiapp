import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatEntero } from '@/lib/format';
import { ETIQUETA_PERIODO, formatCop } from '../lib/formato.js';
import type { IPlanCatalogo, PeriodoCobro } from '../types/index.js';

interface Props {
  plan: IPlanCatalogo;
  periodo: PeriodoCobro;
  seleccionado: boolean;
  onSelect: () => void;
}

/**
 * Opción de plan. Es un radio (una sola elección), por eso `role="radio"`: lo lee como tal un
 * lector de pantalla y se opera con teclado. Muestra el total del periodo y su equivalente mensual.
 */
export function PlanOptionCard({ plan, periodo, seleccionado, onSelect }: Props): React.ReactElement | null {
  const precio = plan.precios[periodo];
  if (!precio) return null;
  const { limites } = plan;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={seleccionado}
      onClick={onSelect}
      className={cn(
        'relative flex w-full flex-col gap-3 rounded-lg border bg-card p-4 text-left',
        'transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.99]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        seleccionado ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-base font-semibold text-foreground">{plan.nombre}</span>
        <span
          aria-hidden="true"
          className={cn(
            'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150',
            seleccionado ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
          )}
        >
          {seleccionado && <Check className="size-3" />}
        </span>
      </span>

      {plan.descripcion && <span className="text-sm text-muted-foreground">{plan.descripcion}</span>}

      <span className="flex flex-col">
        <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
          {formatCop(precio.totalCop)}
        </span>
        <span className="text-xs text-muted-foreground">
          {ETIQUETA_PERIODO[periodo]}, IVA incluido
          {periodo !== 'mensual' && <> · equivale a {formatCop(precio.equivalenteMensualCop)} al mes</>}
        </span>
      </span>

      <ul className="space-y-1 text-sm text-muted-foreground">
        <li>{formatEntero(limites.usuarios)} usuarios</li>
        <li>{formatEntero(limites.mensajesMes)} mensajes al mes</li>
        <li>{formatEntero(limites.leads)} leads</li>
        <li>{formatEntero(limites.campanasMes)} campañas al mes</li>
      </ul>
    </button>
  );
}
