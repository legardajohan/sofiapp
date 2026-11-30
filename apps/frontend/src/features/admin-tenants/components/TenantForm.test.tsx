import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TenantForm } from './TenantForm.js';
import type { IPlan } from '../../admin-plans/types/index.js';
import type { CreateTenantPayload } from '../types/index.js';

const PLAN = {
  _id: 'plan-1',
  nombre: 'Plan Pro',
  descripcion: null,
  activo: true,
  featured: false,
  precios: { mensual: '119000', trimestral: null, semestral: null, anual: '1190000' },
  limites: { usuarios: 5, administradores: 1, mensajesMes: 1000, leads: 500, campanasMes: 2 },
} as unknown as IPlan;

async function fillBasics(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByLabelText('Nombre *'), 'Nueva SA');
  await user.type(screen.getByLabelText('Email contacto *'), 'n@n.com');
  await user.type(screen.getByLabelText('Teléfono *'), '3001234567');
}

describe('TenantForm — plan on create (HU-SAAS-05)', () => {
  it('has no native select, preselects «Sin plan» and sends no plan', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    render(<TenantForm plans={[PLAN]} onSuccess={onSuccess} onCancel={vi.fn()} />);

    expect(document.querySelector('select#tenant-plan-id')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Plan' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Sin plan' })).toBeChecked();

    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: 'Crear empresa' }));
    const payload = onSuccess.mock.calls[0]?.[0] as CreateTenantPayload;
    expect(payload).not.toHaveProperty('planId');
    expect(payload.plan).toBeUndefined();
  });

  it('with a plan and period sends plan { planId, period } and no root planId', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    render(<TenantForm plans={[PLAN]} onSuccess={onSuccess} onCancel={vi.fn()} />);

    await fillBasics(user);
    await user.click(screen.getByRole('combobox', { name: 'Periodo de Plan Pro' }));
    await user.click(await screen.findByRole('option', { name: 'Anual' }));
    await user.click(screen.getByRole('radio', { name: 'Plan Pro' }));
    expect(screen.getByText('Se activa hoy con el periodo anual.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Crear empresa' }));

    const payload = onSuccess.mock.calls[0]?.[0] as CreateTenantPayload;
    expect(payload.plan).toEqual({ planId: 'plan-1', period: 'anual' });
    expect(payload).not.toHaveProperty('planId');
  });
});
