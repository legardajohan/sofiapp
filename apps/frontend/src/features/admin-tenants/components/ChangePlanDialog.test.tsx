import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChangePlanDialog } from './ChangePlanDialog.js';
import { changeTenantPlan } from '../../../api/admin-tenants.js';
import type { IPlan } from '../../admin-plans/types/index.js';
import type { IAdminSubscription } from '../types/index.js';

vi.mock('../../../api/admin-tenants.js', () => ({ changeTenantPlan: vi.fn() }));

function makePlan(id: string, nombre: string): IPlan {
  return {
    _id: id,
    nombre,
    descripcion: null,
    activo: true,
    featured: false,
    precios: { mensual: '119000', trimestral: null, semestral: null, anual: '1190000' },
    limites: { usuarios: 5, administradores: 1, mensajesMes: 1000, leads: 500, campanasMes: 2 },
  } as unknown as IPlan;
}

const PLANS = [makePlan('plan-a', 'Starter'), makePlan('plan-b', 'Pro')];

const ACTIVE: IAdminSubscription = {
  estado: 'activa',
  planId: 'plan-a',
  planVersion: 1,
  periodo: 'anual',
  vigenciaDesde: '2026-01-01T12:00:00.000Z',
  vigenciaHasta: '2027-01-01T12:00:00.000Z',
  origen: 'manual',
  activatedBy: 'u1',
  activatedAt: '2026-01-01T12:00:00.000Z',
  planChangedBy: null,
  planChangedAt: null,
};

function renderDialog(subscription: IAdminSubscription | undefined): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ChangePlanDialog tenantId="t1" tenantName="Acme" plans={PLANS} subscription={subscription} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ChangePlanDialog (HU-SAAS-05)', () => {
  it('without a subscription the trigger is disabled and says why', () => {
    renderDialog({ ...ACTIVE, estado: 'sin_plan', planId: null, periodo: null });
    expect(screen.getByRole('button', { name: 'Cambiar plan' })).toBeDisabled();
    expect(screen.getByText('Primero activa un plan')).toBeInTheDocument();
  });

  it('shows the current validity, fixed period text, and the current plan disabled', async () => {
    const user = userEvent.setup();
    renderDialog(ACTIVE);
    await user.click(screen.getByRole('button', { name: 'Cambiar plan' }));

    expect(await screen.findByText('La vigencia no cambia.')).toBeInTheDocument();
    expect(screen.getByText(/Vigente del .* al /)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Starter' })).toBeDisabled();
    expect(screen.getByText('Plan actual')).toBeInTheDocument();
  });

  it('sends nothing until the second step is confirmed, then sends only { planId }', async () => {
    const user = userEvent.setup();
    vi.mocked(changeTenantPlan).mockResolvedValue({} as Awaited<ReturnType<typeof changeTenantPlan>>);
    renderDialog(ACTIVE);
    await user.click(screen.getByRole('button', { name: 'Cambiar plan' }));

    expect(await screen.findByRole('button', { name: 'Continuar' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Pro' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByText(/Starter → Pro/)).toBeInTheDocument();
    expect(screen.getByText(/no cambian\. No se cobra ni se factura\./)).toBeInTheDocument();
    expect(changeTenantPlan).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirmar cambio' }));
    await waitFor(() => expect(changeTenantPlan).toHaveBeenCalledWith('t1', { planId: 'plan-b' }));
  });

  it('shows the backend error in the confirm step and stays open', async () => {
    const user = userEvent.setup();
    vi.mocked(changeTenantPlan).mockRejectedValue({
      response: { data: { message: 'La empresa ya tiene ese plan.' } },
    });
    renderDialog(ACTIVE);
    await user.click(screen.getByRole('button', { name: 'Cambiar plan' }));
    await user.click(await screen.findByRole('radio', { name: 'Pro' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar cambio' }));

    expect(await screen.findByText('La empresa ya tiene ese plan.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar cambio' })).toBeInTheDocument();
  });
});
