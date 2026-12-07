import { useId, useState } from 'react';
import type { PeriodoCobro } from '@sofiapp/shared';
import { Card } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { PlanCard } from './PlanCard.js';
import { availablePeriods, resolveInitialPeriod } from './plan-card.periods.js';
import type { PlanCardData } from './plan-card.types.js';

export interface PlanPeriodSelection {
  planId: string;
  period: PeriodoCobro;
}

export interface PlanPeriodPickerProps {
  plans: PlanCardData[];
  value: PlanPeriodSelection | null;
  onChange: (value: PlanPeriodSelection | null) => void;
  /** Accessible name of the radiogroup. */
  label: string;
  /** Adds an explicit «no plan» option that maps to `null`. */
  noneOption?: { label: string; description?: string };
  /** planId -> reason; the card is disabled and shows that reason (e.g. lower tiers). */
  disabledReasons?: Partial<Record<string, string>>;
  /** Initial period per card (ignored when it has no price). */
  defaultPeriods?: Partial<Record<string, PeriodoCobro>>;
  disabled?: boolean;
}

const NONE_VALUE = '__none__';
const NO_PRICES_REASON = 'Sin precios de cobro: cárgalos en Planes para poder elegirlo.';

/**
 * One grid of `PlanCard`s to pick plan + period. Each card keeps its own period; the period of the
 * chosen card is the one emitted. The grid has inner padding so the featured halo and the
 * «Recomendado» label are not clipped by a scrolling `DialogContent`.
 */
export function PlanPeriodPicker({
  plans,
  value,
  onChange,
  label,
  noneOption,
  disabledReasons,
  defaultPeriods,
  disabled = false,
}: PlanPeriodPickerProps): React.ReactElement {
  const [picked, setPicked] = useState<Partial<Record<string, PeriodoCobro>>>({});

  const periodOf = (card: PlanCardData): PeriodoCobro | null => {
    if (value?.planId === card.id) return value.period;
    const own = picked[card.id];
    if (own !== undefined && availablePeriods(card.prices).includes(own)) return own;
    return resolveInitialPeriod(card.prices, defaultPeriods?.[card.id]);
  };

  const handleValueChange = (next: string): void => {
    if (next === NONE_VALUE) {
      onChange(null);
      return;
    }
    const card = plans.find((p) => p.id === next);
    const period = card ? periodOf(card) : null;
    if (card && period) onChange({ planId: card.id, period });
  };

  const handlePeriodChange = (card: PlanCardData, period: PeriodoCobro): void => {
    setPicked((prev) => ({ ...prev, [card.id]: period }));
    if (value?.planId === card.id) onChange({ planId: card.id, period });
  };

  const groupValue = value?.planId ?? (noneOption ? NONE_VALUE : '');

  return (
    <RadioGroup
      aria-label={label}
      value={groupValue}
      onValueChange={handleValueChange}
      disabled={disabled}
      className="grid gap-6 p-2 pt-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {noneOption && (
        <NoPlanCard
          label={noneOption.label}
          description={noneOption.description}
          selected={value === null}
          disabled={disabled}
          onSelect={() => onChange(null)}
        />
      )}
      {plans.map((card) => {
        const noPrices = availablePeriods(card.prices).length === 0;
        const reason = disabledReasons?.[card.id] ?? (noPrices ? NO_PRICES_REASON : undefined);
        const period = periodOf(card);
        return (
          <PlanCard
            key={card.id}
            mode="selectable"
            plan={card}
            {...(period ? { period } : {})}
            onPeriodChange={(next) => handlePeriodChange(card, next)}
            selected={value?.planId === card.id}
            onSelect={() => handleValueChange(card.id)}
            disabled={disabled || reason !== undefined}
            {...(reason !== undefined ? { disabledReason: reason } : {})}
          />
        );
      })}
    </RadioGroup>
  );
}

interface NoPlanCardProps {
  label: string;
  description: string | undefined;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}

function NoPlanCard({
  label,
  description,
  selected,
  disabled,
  onSelect,
}: NoPlanCardProps): React.ReactElement {
  const uid = useId();
  const radioId = `${uid}-none`;
  const descId = `${uid}-none-desc`;
  return (
    <Card
      onClick={disabled ? undefined : onSelect}
      className={cn(
        'flex h-full min-h-32 cursor-pointer flex-col gap-2 rounded-2xl bg-card p-6 transition-[border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none',
        !selected && 'hover:border-muted-foreground/40',
        selected && 'border-primary ring-1 ring-inset ring-primary',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <div className="flex items-baseline gap-3">
        <RadioGroupItem
          value={NONE_VALUE}
          id={radioId}
          aria-describedby={description ? descId : undefined}
          className="shrink-0 translate-y-0.5 focus-visible:ring-2"
        />
        <label htmlFor={radioId} className="cursor-pointer text-2xl font-semibold tracking-tight">
          {label}
        </label>
      </div>
      {description && (
        <p id={descId} className="text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </Card>
  );
}
