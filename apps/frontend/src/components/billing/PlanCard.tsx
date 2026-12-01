import { useId, useState } from 'react';
import type { PeriodoCobro } from '@sofiapp/shared';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import { FeaturedGlow } from './FeaturedGlow.js';
import { PlanCapabilities } from './PlanCapabilities.js';
import { PERIOD_TEXT, availablePeriods, resolveInitialPeriod } from './plan-card.periods.js';
import type { PlanCardPrice, PlanCardProps } from './plan-card.types.js';

const PERIOD_SELECTOR = '[data-plan-card-period]';

function formatCop(value: string): string {
  return formatCurrency(Number(value), 'COP');
}

interface ActivePeriod {
  active: PeriodoCobro | null;
  options: PeriodoCobro[];
  change: (period: PeriodoCobro) => void;
}

/** Period currently shown: the controlled one, else the user's pick, else the initial one. */
function useActivePeriod(props: PlanCardProps): ActivePeriod {
  const { plan, period, defaultPeriod, onPeriodChange } = props;
  const [picked, setPicked] = useState<PeriodoCobro | null>(null);
  const options = availablePeriods(plan.prices);
  const initial = resolveInitialPeriod(plan.prices, defaultPeriod);
  // Derived, not synced in an effect: if the pick loses its price the card falls back to the initial.
  const uncontrolled = picked !== null && options.includes(picked) ? picked : initial;
  const active = period !== undefined && options.includes(period) ? period : uncontrolled;

  const change = (next: PeriodoCobro): void => {
    setPicked(next);
    onPeriodChange?.(next);
  };
  return { active, options, change };
}

interface PriceLineProps {
  period: PeriodoCobro;
  price: PlanCardPrice;
  id: string;
}

function PriceLine({ period, price, id }: PriceLineProps): React.ReactElement {
  const equivalent = period !== 'mensual' ? price.monthlyEquivalentCop : null;
  return (
    <p id={id} className="text-sm text-muted-foreground">
      {PERIOD_TEXT[period].label}, IVA incluido
      {equivalent !== null && ` · equivale a ${formatCop(equivalent)} al mes`}
    </p>
  );
}

/**
 * The one plan card of the app: name and price of the chosen period on the same line, its own period
 * selector, capabilities with icons and, when `plan.featured`, the animated border.
 * `selectable` must live inside a shadcn `RadioGroup` (the radio value is `plan.id`).
 */
export function PlanCard(props: PlanCardProps): React.ReactElement {
  const { plan, badges, footer, className } = props;
  const { active, options, change } = useActivePeriod(props);
  const price = active === null ? undefined : plan.prices[active];

  const uid = useId();
  const nameId = `${uid}-name`;
  const priceId = `${uid}-price`;
  const reasonId = `${uid}-reason`;

  const selectable = props.mode === 'selectable';
  const disabled = props.mode === 'selectable' && props.disabled === true;
  const reason = props.mode === 'selectable' ? props.disabledReason : undefined;
  const selected = props.mode === 'selectable' && props.selected;
  const describedBy = [priceId, disabled && reason ? reasonId : null].filter(Boolean).join(' ');

  const handleClick = (event: React.MouseEvent<HTMLElement>): void => {
    if (props.mode !== 'selectable' || disabled) return;
    const target = event.target as Node;
    // `contains` filters the clicks of the Select content: it lives in a portal but bubbles through
    // the React tree.
    if (!event.currentTarget.contains(target)) return;
    if (target instanceof Element && target.closest(PERIOD_SELECTOR)) return;
    props.onSelect();
  };

  return (
    <FeaturedGlow active={plan.featured} className={className}>
      <Card
        role={selectable ? undefined : 'article'}
        aria-labelledby={selectable ? undefined : nameId}
        onClick={selectable ? handleClick : undefined}
        className={cn(
          'flex h-full min-w-0 flex-col gap-4 rounded-2xl bg-card p-6 transition-[border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none',
          selectable && !disabled && !selected && 'cursor-pointer hover:border-muted-foreground/40',
          selectable && !disabled && selected && 'cursor-pointer',
          selected && 'border-primary ring-1 ring-inset ring-primary',
          selected && plan.featured && 'featured-glow-sweep',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-baseline gap-x-3">
            {props.mode === 'selectable' && (
              <RadioGroupItem
                value={plan.id}
                disabled={disabled}
                aria-labelledby={nameId}
                aria-describedby={describedBy}
                className="shrink-0 translate-y-0.5 focus-visible:ring-2"
              />
            )}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h3 id={nameId} className="break-words text-2xl font-semibold tracking-tight text-foreground">
                {plan.name}
              </h3>
              {price && active && (
                <span
                  key={active}
                  className="flex items-baseline gap-1 duration-150 animate-in fade-in-0 motion-reduce:animate-none"
                >
                  <span className="text-xl font-semibold tabular-nums text-foreground">
                    {formatCop(price.totalCop)}
                  </span>
                  <span className="text-sm text-muted-foreground">{PERIOD_TEXT[active].perUnit}</span>
                </span>
              )}
            </div>
          </div>
          {badges && <div className="flex flex-wrap items-center gap-1.5">{badges}</div>}
        </header>

        {plan.description && (
          <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {plan.description}
          </p>
        )}

        <div className="space-y-2" data-plan-card-period="">
          {options.length >= 2 && active && (
            <Select value={active} onValueChange={(value) => change(value as PeriodoCobro)}>
              <SelectTrigger
                size="sm"
                aria-label={`Periodo de ${plan.name}`}
                className="w-auto max-w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option} value={option}>
                    {PERIOD_TEXT[option].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {options.length === 1 && active && (
            <p className="text-sm font-medium text-foreground">
              Cobro {PERIOD_TEXT[active].label.toLowerCase()}
            </p>
          )}
          {options.length === 0 && <p className="text-sm text-muted-foreground">Sin precios de cobro</p>}
        </div>

        {price && active && (
          <div key={active} className="space-y-2 duration-150 animate-in fade-in-0 motion-reduce:animate-none">
            <PriceLine period={active} price={price} id={priceId} />
            {price.savingsPct !== null && (
              <Badge variant="success">Ahorras {price.savingsPct} % frente al mensual</Badge>
            )}
          </div>
        )}

        <PlanCapabilities capabilities={plan.capabilities} />

        {disabled && reason && (
          <p id={reasonId} className="text-sm font-medium text-muted-foreground">
            {reason}
          </p>
        )}

        {footer && <div className="mt-auto border-t border-border pt-3">{footer}</div>}
      </Card>
    </FeaturedGlow>
  );
}
