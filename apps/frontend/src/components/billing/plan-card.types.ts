import type { PeriodoCobro } from '@sofiapp/shared';

export interface PlanCardPrice {
  /** COP, VAT included, decimal string (ADR 0005). */
  totalCop: string;
  /** null = not shown (never shown for mensual). */
  monthlyEquivalentCop: string | null;
  /** Comes from the backend; null = no savings text. */
  savingsPct: number | null;
}

export interface PlanCardCapabilities {
  users?: number;
  admins?: number;
  messagesPerMonth?: number;
  leads?: number;
  campaignsPerMonth?: number;
  /** Count of allowed profiles. */
  profiles?: number;
}

/** Neutral model of a plan: the card knows neither `IPlan` nor `ICatalogPlan` (see the adapters). */
export interface PlanCardData {
  id: string;
  name: string;
  description: string | null;
  featured: boolean;
  /** Only periods with a price. A missing key means the period is not offered. */
  prices: Partial<Record<PeriodoCobro, PlanCardPrice>>;
  capabilities: PlanCardCapabilities;
}

interface PlanCardBaseProps {
  plan: PlanCardData;
  /** Controlled period. Requires `onPeriodChange`. */
  period?: PeriodoCobro;
  /** Uncontrolled initial period; ignored if it has no price. */
  defaultPeriod?: PeriodoCobro;
  onPeriodChange?: (period: PeriodoCobro) => void;
  /** Extra badges next to the name (status, tier...). */
  badges?: React.ReactNode;
  /** Bottom slot (actions, notes), after the capabilities and separated by a border. */
  footer?: React.ReactNode;
  className?: string;
}

export interface PlanCardDisplayProps extends PlanCardBaseProps {
  mode: 'display';
}

export interface PlanCardSelectableProps extends PlanCardBaseProps {
  mode: 'selectable';
  /** Must be rendered inside a shadcn `RadioGroup`; the radio value is `plan.id`. */
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
  /** Visible text + aria-describedby on the radio (e.g. "Contáctanos para bajar de plan"). */
  disabledReason?: string;
}

export type PlanCardProps = PlanCardDisplayProps | PlanCardSelectableProps;
