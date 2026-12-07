import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RadioGroup } from '@/components/ui/radio-group';
import { PlanCard } from './PlanCard.js';
import type { PlanCardData } from './plan-card.types.js';

function makePlan(overrides: Partial<PlanCardData> = {}): PlanCardData {
  return {
    id: 'pro',
    name: 'Pro',
    description: null,
    featured: false,
    prices: {
      mensual: { totalCop: '119000', monthlyEquivalentCop: null, savingsPct: null },
      trimestral: { totalCop: '321300', monthlyEquivalentCop: '107100.00', savingsPct: 10 },
      anual: { totalCop: '1142400', monthlyEquivalentCop: '95200.00', savingsPct: null },
    },
    capabilities: { users: 5, messagesPerMonth: 1000, leads: 500, campaignsPerMonth: 3 },
    ...overrides,
  };
}

async function pickPeriod(user: ReturnType<typeof userEvent.setup>, plan: string, label: string): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: `Periodo de ${plan}` }));
  await user.click(await screen.findByRole('option', { name: label }));
}

describe('PlanCard period', () => {
  it('changes price, monthly equivalent and savings text with the selected period', async () => {
    const user = userEvent.setup();
    render(<PlanCard mode="display" plan={makePlan()} />);

    expect(screen.getByText(/119\.000/)).toBeInTheDocument();
    expect(screen.queryByText(/equivale a/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ahorras/)).not.toBeInTheDocument();

    await pickPeriod(user, 'Pro', 'Trimestral');
    expect(screen.getByText(/321\.300/)).toBeInTheDocument();
    expect(screen.getByText(/equivale a .*107\.100 al mes/)).toBeInTheDocument();
    expect(screen.getByText('Ahorras 10 % frente al mensual')).toBeInTheDocument();
  });

  it('shows no savings text when savingsPct is null', async () => {
    const user = userEvent.setup();
    render(<PlanCard mode="display" plan={makePlan()} />);
    await pickPeriod(user, 'Pro', 'Anual');
    expect(screen.getByText(/equivale a .*95\.200 al mes/)).toBeInTheDocument();
    expect(screen.queryByText(/Ahorras/)).not.toBeInTheDocument();
  });

  it('only offers periods with a price', async () => {
    const user = userEvent.setup();
    render(<PlanCard mode="display" plan={makePlan()} />);
    await user.click(screen.getByRole('combobox', { name: 'Periodo de Pro' }));
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(options).toEqual(['Mensual', 'Trimestral', 'Anual']);
  });

  it('renders fixed text without a select when there is a single period', () => {
    const plan = makePlan({
      prices: { mensual: { totalCop: '50000', monthlyEquivalentCop: null, savingsPct: null } },
    });
    render(<PlanCard mode="display" plan={plan} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('Cobro mensual')).toBeInTheDocument();
  });

  it('says there are no prices and shows no price when none is offered', () => {
    render(<PlanCard mode="display" plan={makePlan({ prices: {} })} />);
    expect(screen.getByText('Sin precios de cobro')).toBeInTheDocument();
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
  });

  it('starts at the first period with a price and ignores a defaultPeriod without price', () => {
    const plan = makePlan({
      prices: { semestral: { totalCop: '600000', monthlyEquivalentCop: '100000.00', savingsPct: 5 } },
    });
    render(<PlanCard mode="display" plan={plan} defaultPeriod="anual" />);
    expect(screen.getByText(/Semestral, IVA incluido/)).toBeInTheDocument();
  });

  it('honors a defaultPeriod that has a price', () => {
    render(<PlanCard mode="display" plan={makePlan()} defaultPeriod="anual" />);
    expect(screen.getByText(/Anual, IVA incluido/)).toBeInTheDocument();
  });

  it('keeps the period of each card independent and never selects', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <RadioGroup value="">
        <PlanCard mode="selectable" plan={makePlan()} selected={false} onSelect={onSelect} />
        <PlanCard
          mode="selectable"
          plan={makePlan({ id: 'basic', name: 'Basic' })}
          selected={false}
          onSelect={onSelect}
        />
      </RadioGroup>,
    );
    await pickPeriod(user, 'Pro', 'Trimestral');
    expect(screen.getAllByText(/Mensual, IVA incluido/)).toHaveLength(1);
    expect(screen.getAllByText(/Trimestral, IVA incluido/)).toHaveLength(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('works controlled by the screen', async () => {
    const user = userEvent.setup();
    const onPeriodChange = vi.fn();
    render(<PlanCard mode="display" plan={makePlan()} period="anual" onPeriodChange={onPeriodChange} />);
    expect(screen.getByText(/Anual, IVA incluido/)).toBeInTheDocument();
    await pickPeriod(user, 'Pro', 'Mensual');
    expect(onPeriodChange).toHaveBeenCalledWith('mensual');
  });
});

describe('PlanCard capabilities', () => {
  it('lists only the capabilities with data', () => {
    render(<PlanCard mode="display" plan={makePlan({ capabilities: { users: 5, profiles: 2 } })} />);
    expect(screen.getByText('5 usuarios')).toBeInTheDocument();
    expect(screen.getByText('2 perfiles')).toBeInTheDocument();
    expect(screen.queryByText(/administradores/)).not.toBeInTheDocument();
    expect(screen.queryByText(/leads/)).not.toBeInTheDocument();
  });

  it('renders all six with decorative icons', () => {
    const { container } = render(
      <PlanCard
        mode="display"
        plan={makePlan({
          capabilities: {
            users: 1,
            admins: 2,
            messagesPerMonth: 3,
            leads: 4,
            campaignsPerMonth: 5,
            profiles: 6,
          },
        })}
      />,
    );
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(6);
    expect(container.querySelectorAll('li svg[aria-hidden="true"]')).toHaveLength(6);
  });
});

describe('PlanCard modes', () => {
  it('display mode is an article named by the plan, with no radio', () => {
    render(<PlanCard mode="display" plan={makePlan()} />);
    expect(screen.getByRole('article', { name: 'Pro' })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('selectable exposes a radio named by the plan with aria-checked', () => {
    render(
      <RadioGroup value="pro">
        <PlanCard mode="selectable" plan={makePlan()} selected onSelect={vi.fn()} />
      </RadioGroup>,
    );
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Pro' })).toHaveAttribute('aria-checked', 'true');
  });

  it('selects by clicking the card and with the keyboard', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <RadioGroup value="">
        <PlanCard mode="selectable" plan={makePlan()} selected={false} onSelect={onSelect} />
      </RadioGroup>,
    );
    await user.click(screen.getByRole('heading', { name: 'Pro' }));
    expect(onSelect).toHaveBeenCalledTimes(1);

    screen.getByRole('radio', { name: 'Pro' }).focus();
    await user.keyboard(' ');
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('does not select when picking an option of the period select', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <RadioGroup value="">
        <PlanCard mode="selectable" plan={makePlan()} selected={false} onSelect={onSelect} />
      </RadioGroup>,
    );
    await pickPeriod(user, 'Pro', 'Anual');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('disabled blocks selection, shows the reason and keeps the period select usable', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <RadioGroup value="">
        <PlanCard
          mode="selectable"
          plan={makePlan()}
          selected={false}
          onSelect={onSelect}
          disabled
          disabledReason="Contáctanos para bajar de plan"
        />
      </RadioGroup>,
    );
    const radio = screen.getByRole('radio', { name: 'Pro' });
    expect(radio).toBeDisabled();
    const reason = screen.getByText('Contáctanos para bajar de plan');
    expect(radio.getAttribute('aria-describedby')).toContain(reason.id);

    await user.click(screen.getByRole('heading', { name: 'Pro' }));
    expect(onSelect).not.toHaveBeenCalled();

    await pickPeriod(user, 'Pro', 'Anual');
    expect(screen.getByText(/Anual, IVA incluido/)).toBeInTheDocument();
  });
});

describe('PlanCard featured', () => {
  it('wraps a featured plan in the glow with the label', () => {
    const { container } = render(<PlanCard mode="display" plan={makePlan({ featured: true })} />);
    expect(container.querySelector('[data-featured="true"]')).not.toBeNull();
    expect(screen.getByText('Recomendado')).toBeInTheDocument();
  });

  it('adds no glow to a plan that is not featured, even with annual price', () => {
    const { container } = render(<PlanCard mode="display" plan={makePlan()} />);
    expect(container.querySelector('[data-featured]')).toBeNull();
    expect(screen.queryByText('Recomendado')).not.toBeInTheDocument();
  });
});

describe('PlanCard calm selection (DSN-06)', () => {
  function renderSelectable(plan: PlanCardData, selected: boolean): HTMLElement {
    const { container } = render(
      <RadioGroup value={selected ? plan.id : ''} aria-label="Plan">
        <PlanCard mode="selectable" plan={plan} selected={selected} onSelect={vi.fn()} />
      </RadioGroup>,
    );
    return container.querySelector('[role="radiogroup"] .rounded-2xl.flex-col') as HTMLElement;
  }

  it('renders a compact period trigger', () => {
    render(<PlanCard mode="display" plan={makePlan()} />);
    expect(screen.getByRole('combobox', { name: 'Periodo de Pro' })).toHaveAttribute('data-size', 'sm');
  });

  it('keeps the selected featured card opaque and adds the sweep', () => {
    const card = renderSelectable(makePlan({ featured: true }), true);
    expect(card).toHaveClass('featured-glow-sweep', 'bg-card', 'border-primary', 'ring-inset');
    expect(card.className).not.toMatch(/bg-primary\//);
  });

  it('adds no sweep to an unselected featured card', () => {
    const card = renderSelectable(makePlan({ featured: true }), false);
    expect(card).not.toHaveClass('featured-glow-sweep');
    expect(card).not.toHaveClass('border-primary');
  });

  it('marks a selected normal card inward, without sweep or tint', () => {
    const card = renderSelectable(makePlan(), true);
    expect(card).toHaveClass('border-primary', 'ring-inset', 'bg-card');
    expect(card).not.toHaveClass('featured-glow-sweep');
    expect(card.className).not.toMatch(/bg-primary\//);
  });

  it('adds no sweep in display mode even when featured', () => {
    const { container } = render(<PlanCard mode="display" plan={makePlan({ featured: true })} />);
    expect(container.querySelector('.featured-glow-sweep')).toBeNull();
  });
});
