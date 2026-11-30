import { Coins, DollarSign, Pencil, Trash2 } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PlanCard } from '@/components/billing';
import { formatCurrency } from '../../../lib/currency.js';
import { adminPlanToCardData } from '../lib/to-plan-card.js';
import { precioEnCop } from '../pricing.js';
import type { IPlan } from '../types/index.js';

interface Props {
  plans: IPlan[];
  copRate?: number | null;
  onEdit: (plan: IPlan) => void;
  onDelete: (plan: IPlan) => void;
}

function PlanBadges({ plan }: { plan: IPlan }): React.ReactElement {
  return (
    <>
      <Badge
        variant="outline"
        className={
          plan.activo ? 'border-transparent bg-success-subtle text-success' : 'bg-muted text-muted-foreground'
        }
      >
        {plan.activo ? 'activo' : 'inactivo'}
      </Badge>
      {plan.activo && !plan.pagable && (
        <Badge variant="outline" className="border-warning/40 bg-warning-subtle text-warning">
          No pagable
        </Badge>
      )}
      <Badge variant="outline" className="text-muted-foreground">
        {plan.tier === null ? 'Sin nivel' : `Nivel ${plan.tier}`}
      </Badge>
    </>
  );
}

interface FooterProps {
  plan: IPlan;
  copRate?: number | null;
  onEdit: (plan: IPlan) => void;
  onDelete: (plan: IPlan) => void;
}

function PlanFooter({ plan, copRate, onEdit, onDelete }: FooterProps): React.ReactElement {
  const cop = precioEnCop(plan.precio, copRate);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        <DollarSign className="size-3.5" aria-hidden="true" />
        Referencia de costeo {formatCurrency(plan.precio, 'USD')} USD
        <span className="inline-flex items-center gap-1">
          <Coins className="size-3.5" aria-hidden="true" />≈ {formatCurrency(cop, 'COP')}
        </span>
      </p>
      <div className="flex gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Editar"
          title="Editar"
          className="text-primary"
          onClick={() => onEdit(plan)}
        >
          <Pencil className="size-4" />
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Eliminar"
              title="Eliminar"
              className="text-destructive"
            >
              <Trash2 className="size-4" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar el plan "{plan.nombre}"?</AlertDialogTitle>
              <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => onDelete(plan)}>Eliminar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

export function PlanCards({ plans, copRate, onEdit, onDelete }: Props): React.ReactElement {
  if (plans.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border py-14 text-center text-muted-foreground">
        <Coins className="mx-auto mb-2 size-6 opacity-60" />
        No hay planes registrados.
      </div>
    );
  }

  // `gap-6` and the outer padding leave room for the blurred halo of the featured card.
  return (
    <div className="grid grid-cols-1 gap-6 p-3 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((plan) => (
        <PlanCard
          key={plan._id}
          mode="display"
          plan={adminPlanToCardData(plan)}
          badges={<PlanBadges plan={plan} />}
          footer={<PlanFooter plan={plan} copRate={copRate} onEdit={onEdit} onDelete={onDelete} />}
        />
      ))}
    </div>
  );
}
