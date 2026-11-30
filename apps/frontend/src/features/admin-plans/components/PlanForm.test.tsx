import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlanForm } from './PlanForm.js';
import type { IPlan } from '../types/index.js';

vi.mock('../hooks/useExchangeRate.js', () => ({
  useExchangeRate: () => ({ rate: 4000, estado: 'CURRENT', isLoading: false, refetch: vi.fn() }),
}));

const existing: IPlan = {
  _id: 'p1',
  nombre: 'Pro',
  limites: { usuarios: 5, administradores: 1, mensajesMes: 1000, leads: 500, campanasMes: 3 },
  precio: 30,
  precios: { mensual: '100000', trimestral: null, semestral: null, anual: null },
  pagable: true,
  tier: 2,
  featured: false,
  savingsPct: { mensual: null, trimestral: null, semestral: null, anual: null },
  activo: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function renderForm(props: Partial<React.ComponentProps<typeof PlanForm>>): void {
  render(<PlanForm onSuccess={vi.fn()} onCancel={vi.fn()} {...props} />);
}

describe('PlanForm tier and featured', () => {
  it('sends a numeric tier and the featured flag when editing', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    renderForm({ plan: existing, onSuccess });

    const tier = screen.getByLabelText(/Nivel/);
    await user.clear(tier);
    await user.type(tier, '3');
    await user.click(screen.getByRole('switch', { name: 'Plan destacado' }));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ tier: 3, featured: true }));
  });

  it('sends tier and featured when creating', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    renderForm({ onSuccess });

    await user.type(screen.getAllByRole('textbox')[0]!, 'Nuevo');
    await user.type(screen.getByLabelText(/Nivel/), '1');
    await user.click(screen.getByRole('button', { name: 'Crear plan' }));

    expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ tier: 1, featured: false }));
  });

  it('does not submit without a tier', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    renderForm({ plan: { ...existing, tier: null }, onSuccess });

    expect(screen.getByLabelText(/Nivel/)).toHaveValue(null);
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('names the current featured plan in the warning', () => {
    renderForm({ plan: existing, currentFeaturedName: 'Enterprise' });
    expect(screen.getByText(/al marcarlo, Enterprise deja de serlo/)).toBeInTheDocument();
  });
});
