import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PurchaseStep } from '../../useCheckoutStore.js';

const STEPS: { key: PurchaseStep; label: string }[] = [
  { key: 'plan', label: 'Plan' },
  { key: 'fiscal', label: 'Datos de facturación' },
  { key: 'review', label: 'Resumen' },
];

/** Progress of the purchase: a real sequence, so the numbers carry order. Not clickable (use «Atrás»). */
export function PurchaseStepper({ current }: { current: PurchaseStep }): React.ReactElement {
  const currentIndex = STEPS.findIndex((s) => s.key === current);
  return (
    <ol aria-label="Pasos de la compra" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        return (
          <li
            key={step.key}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 transition-colors duration-150 ease-out motion-reduce:transition-none',
              active ? 'font-medium text-foreground' : 'text-muted-foreground',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-5 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                active || done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              {done ? <Check className="size-3" /> : index + 1}
            </span>
            <span>
              <span className="sr-only">{index + 1} </span>
              {step.label}
            </span>
            {index < STEPS.length - 1 && <span aria-hidden="true" className="ml-1 h-px w-4 bg-border sm:w-8" />}
          </li>
        );
      })}
    </ol>
  );
}
