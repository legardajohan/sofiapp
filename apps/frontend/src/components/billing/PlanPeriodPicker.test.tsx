import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlanPeriodPicker, type PlanPeriodSelection } from './PlanPeriodPicker.js';
import { restrictToPeriod } from './plan-card.restrict.js';
import type { PlanCardData } from './plan-card.types.js';

function makePlan(id: string, name: string, prices: PlanCardData['prices'] | null = null): PlanCardData {
  return {
    id,
    name,
    description: null,
    featured: false,
    prices: prices ?? {
      mensual: { totalCop: '119000', monthlyEquivalentCop: null, savingsPct: null },
      anual: { totalCop: '1142400', monthlyEquivalentCop: '95200.00', savingsPct: null },
    },
    capabilities: { users: 5 },
  };
}

const PLANS = [makePlan('starter', 'Starter'), makePlan('pro', 'Pro'), makePlan('empty', 'Vacío', {})];

interface HarnessProps {
  onChange: (value: PlanPeriodSelection | null) => void;
  withNone?: boolean;
  disabledReasons?: Partial<Record<string, string>>;
}

function Harness({ onChange, withNone = false, disabledReasons }: HarnessProps): React.ReactElement {
  const [value, setValue] = useState<PlanPeriodSelection | null>(null);
  return (
    <PlanPeriodPicker
      plans={PLANS}
      value={value}
      label="Plan y periodo"
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      {...(withNone ? { noneOption: { label: 'Sin plan' } } : {})}
      {...(disabledReasons ? { disabledReasons } : {})}
    />
  );
}

async function pickPeriod(user: ReturnType<typeof userEvent.setup>, plan: string, label: string): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: `Periodo de ${plan}` }));
  await user.click(await screen.findByRole('option', { name: label }));
}

describe('PlanPeriodPicker', () => {
  it('renders a radiogroup and emits the period of the chosen card', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    expect(screen.getByRole('radiogroup', { name: 'Plan y periodo' })).toBeInTheDocument();

    await pickPeriod(user, 'Pro', 'Anual');
    expect(onChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: 'Pro' }));
    expect(onChange).toHaveBeenLastCalledWith({ planId: 'pro', period: 'anual' });
  });

  it('changing the period of the chosen card updates the emitted period; another card does not', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await user.click(screen.getByRole('radio', { name: 'Starter' }));
    expect(onChange).toHaveBeenLastCalledWith({ planId: 'starter', period: 'mensual' });

    const callsBefore = onChange.mock.calls.length;
    await pickPeriod(user, 'Pro', 'Anual');
    expect(onChange).toHaveBeenCalledTimes(callsBefore);

    await pickPeriod(user, 'Starter', 'Anual');
    expect(onChange).toHaveBeenLastCalledWith({ planId: 'starter', period: 'anual' });
  });

  it('the none option emits null', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} withNone />);
    expect(screen.getByRole('radio', { name: 'Sin plan' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'Pro' }));
    await user.click(screen.getByRole('radio', { name: 'Sin plan' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('a plan without prices is disabled with its reason, and disabledReasons wins', () => {
    render(<Harness onChange={vi.fn()} disabledReasons={{ empty: 'Plan actual', starter: 'Nivel inferior' }} />);
    expect(screen.getByRole('radio', { name: 'Vacío' })).toBeDisabled();
    expect(screen.getByText('Plan actual')).toBeInTheDocument();
    expect(screen.queryByText(/Sin precios de cobro: cárgalos/)).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Starter' })).toBeDisabled();
    expect(screen.getByText('Nivel inferior')).toBeInTheDocument();
  });

  it('shows the default reason for a plan without prices', () => {
    render(<Harness onChange={vi.fn()} />);
    expect(screen.getByRole('radio', { name: 'Vacío' })).toBeDisabled();
    expect(
      screen.getByText('Sin precios de cobro: cárgalos en Planes para poder elegirlo.'),
    ).toBeInTheDocument();
  });
});

describe('restrictToPeriod', () => {
  it('keeps only the given period or nothing', () => {
    const card = makePlan('pro', 'Pro');
    expect(Object.keys(restrictToPeriod(card, 'anual').prices)).toEqual(['anual']);
    expect(restrictToPeriod(card, 'semestral').prices).toEqual({});
    expect(restrictToPeriod(card, null).prices).toEqual({});
  });
});

describe('PlanPeriodPicker none option (DSN-06)', () => {
  it('keeps the selected no-plan card opaque', () => {
    render(<Harness onChange={vi.fn()} withNone />);
    const card = screen.getByText('Sin plan').closest('.rounded-2xl') as HTMLElement;
    expect(card).toHaveClass('bg-card', 'border-primary', 'ring-inset');
    expect(card.className).not.toMatch(/bg-primary\//);
  });
});
