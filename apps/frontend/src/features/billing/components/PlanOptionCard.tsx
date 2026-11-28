import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatEntero } from '@/lib/format';
import { PERIOD_LABEL, formatCop } from '../lib/format.js';
import type { ICatalogPlan, PeriodoCobro } from '../types/index.js';

interface Props {
  plan: ICatalogPlan;
  period: PeriodoCobro;
  selected: boolean;
  onSelect: () => void;
}

/**
 * Plan option. It is a radio (a single choice), hence `role="radio"`: screen readers announce it as
 * such and it works with the keyboard. Shows the period total and its monthly equivalent.
 */
export function PlanOptionCard({ plan, period, selected, onSelect }: Props): React.ReactElement | null {
  const price = plan.prices[period];
  if (!price) return null;
  const { limits } = plan;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'relative flex w-full flex-col gap-3 rounded-lg border bg-card p-4 text-left',
        'transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.99]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        selected ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-base font-semibold text-foreground">{plan.name}</span>
        <span
          aria-hidden="true"
          className={cn(
            'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150',
            selected ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
          )}
        >
          {selected && <Check className="size-3" />}
        </span>
      </span>

      {plan.description && <span className="text-sm text-muted-foreground">{plan.description}</span>}

      <span className="flex flex-col">
        <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
          {formatCop(price.totalCop)}
        </span>
        <span className="text-xs text-muted-foreground">
          {PERIOD_LABEL[period]}, IVA incluido
          {period !== 'mensual' && <> · equivale a {formatCop(price.monthlyEquivalentCop)} al mes</>}
        </span>
      </span>

      <ul className="space-y-1 text-sm text-muted-foreground">
        <li>{formatEntero(limits.users)} usuarios</li>
        <li>{formatEntero(limits.messagesPerMonth)} mensajes al mes</li>
        <li>{formatEntero(limits.leads)} leads</li>
        <li>{formatEntero(limits.campaignsPerMonth)} campañas al mes</li>
      </ul>
    </button>
  );
}
