import { Coins, DollarSign, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { formatCurrency, formatNumber } from '../../../lib/currency.js';
import { Badge } from '@/components/ui/badge';
import { ahorroVsMensual, formatPrecioCop, margenUsd, periodosConPrecio, precioEnCop } from '../pricing.js';
import { PERIODO_LABELS, type IPlan } from '../types/index.js';

interface Props {
  plans: IPlan[];
  /** TRM COP por USD para derivar el precio en COP. `null`/omitido → "Sin calcular". */
  copRate?: number | null;
  onEdit: (plan: IPlan) => void;
  onDelete: (plan: IPlan) => void;
}

interface Column {
  label: string;
  icon?: LucideIcon;
}

const COLUMNS: Column[] = [
  { label: 'Nombre' },
  { label: 'Usuarios' },
  { label: 'Administradores' },
  { label: 'Mensajes/mes' },
  { label: 'Leads' },
  { label: 'Campañas/mes' },
  { label: 'Ref. USD', icon: DollarSign },
  { label: 'Ref. COP', icon: Coins },
  { label: 'Margen' },
  { label: 'Precios de cobro (COP)' },
  { label: 'Estado' },
  { label: '' },
];

export function PlanTable({ plans, copRate, onEdit, onDelete }: Props): React.ReactElement {
  return (
    <div className="max-h-[70vh] overflow-auto rounded-lg border border-border bg-card">
      <table className="min-w-full divide-y divide-border text-sm">
        <thead className="sticky top-0 z-10 bg-muted">
          <tr>
            {COLUMNS.map(({ label, icon: Icon }) => (
              <th
                key={label || 'acciones'}
                className="px-4 py-3 text-left font-medium uppercase tracking-wider text-muted-foreground"
              >
                <span className="inline-flex items-center gap-1">
                  {Icon && <Icon className="size-3.5 text-muted-foreground" />}
                  {label}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {plans.length === 0 ? (
            <tr>
              <td colSpan={COLUMNS.length} className="py-8 text-center text-muted-foreground">
                No hay planes registrados.
              </td>
            </tr>
          ) : (
            plans.map((plan) => {
              const margen = margenUsd(plan.precio, plan.costoEstimado);
              return (
                <tr key={plan._id} className="transition-colors duration-150 ease-out hover:bg-muted/50">
                  <td className="px-4 py-3 font-medium text-foreground">{plan.nombre}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatNumber(plan.limites?.usuarios)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatNumber(plan.limites?.administradores)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatNumber(plan.limites?.mensajesMes)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatNumber(plan.limites?.leads)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatNumber(plan.limites?.campanasMes)}</td>
                  <td className="px-4 py-3 font-medium text-foreground">
                    {formatCurrency(plan.precio, 'USD')}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {formatCurrency(precioEnCop(plan.precio, copRate), 'COP')}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatCurrency(margen, 'USD')}</td>
                  <td className="px-4 py-3">
                    <PreciosCobro plan={plan} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          plan.activo ? 'bg-success-subtle text-success' : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {plan.activo ? 'activo' : 'inactivo'}
                      </span>
                      {plan.activo && !plan.pagable && (
                        <Badge variant="outline" className="border-warning/40 bg-warning-subtle text-warning">
                          No pagable
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label="Editar"
                        title="Editar"
                        onClick={() => onEdit(plan)}
                        className="rounded-md p-1.5 text-primary transition-transform duration-150 ease-out hover:bg-primary/10 active:scale-[0.95]"
                      >
                        <Pencil className="size-4" />
                      </button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button
                            type="button"
                            aria-label="Eliminar"
                            title="Eliminar"
                            className="rounded-md p-1.5 text-destructive transition-transform duration-150 ease-out hover:bg-destructive/10 active:scale-[0.95]"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>¿Eliminar el plan "{plan.nombre}"?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta acción no se puede deshacer.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => onDelete(plan)}>
                              Eliminar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Un renglón por periodo con precio, con el ahorro frente a pagar el mensual (solo informativo). */
function PreciosCobro({ plan }: { plan: IPlan }): React.ReactElement {
  const periodos = periodosConPrecio(plan.precios);
  if (periodos.length === 0) return <span className="text-muted-foreground">—</span>;
  const ahorro = ahorroVsMensual(plan.precios);
  return (
    <ul className="space-y-0.5">
      {periodos.map((periodo) => (
        <li key={periodo} className="flex items-baseline gap-2 whitespace-nowrap">
          <span className="w-20 text-xs text-muted-foreground">{PERIODO_LABELS[periodo]}</span>
          <span className="tabular-nums text-foreground">{formatPrecioCop(plan.precios[periodo])}</span>
          {ahorro[periodo] !== undefined && (
            <span className="text-xs font-medium text-success">−{ahorro[periodo]} %</span>
          )}
        </li>
      ))}
    </ul>
  );
}
