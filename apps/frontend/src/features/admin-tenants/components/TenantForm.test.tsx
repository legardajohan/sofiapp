import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TenantForm } from './TenantForm.js';
import type { CreateTenantPayload, ITenant } from '../types/index.js';

async function fillBasics(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByLabelText('Nombre *', { selector: '#tenant-nombre' }), 'Nueva SA');
  await user.type(screen.getByLabelText('Email contacto *'), 'n@n.com');
  await user.type(screen.getByLabelText('Teléfono *'), '3001234567');
}

describe('TenantForm — signup without plan (HU-SAAS-06)', () => {
  it('shows no plan picker and no show/hide toggle, and the principal section is always visible', () => {
    render(<TenantForm onSuccess={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText(/Se activa hoy/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /administrador inicial/i })).not.toBeInTheDocument();

    expect(screen.getByRole('group', { name: 'Usuario principal' })).toBeInTheDocument();
    expect(screen.getByText('Con este usuario la empresa entra a pagar su plan.')).toBeInTheDocument();
    for (const id of ['#tenant-admin-nombre', '#tenant-admin-email', '#tenant-admin-password']) {
      expect(document.querySelector(id)).toBeRequired();
    }
  });

  it('sends adminUser and no plan', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    render(<TenantForm onSuccess={onSuccess} onCancel={vi.fn()} />);

    await fillBasics(user);
    await user.type(document.querySelector('#tenant-admin-nombre')!, 'Ana Principal');
    await user.type(document.querySelector('#tenant-admin-email')!, 'ana@n.com');
    await user.type(document.querySelector('#tenant-admin-password')!, 'password123');
    await user.click(screen.getByRole('button', { name: 'Crear empresa' }));

    const payload = onSuccess.mock.calls[0]?.[0] as CreateTenantPayload;
    expect(payload).not.toHaveProperty('plan');
    expect(payload.adminUser).toEqual({
      nombre: 'Ana Principal',
      email: 'ana@n.com',
      password: 'password123',
    });
  });

  it('does not show the principal section when editing', () => {
    const tenant = {
      _id: 't1',
      nombre: 'Vieja SA',
      slug: 'vieja',
      contacto: { email: 'v@v.com', telefono: '3001234567' },
    } as unknown as ITenant;
    render(<TenantForm tenant={tenant} onSuccess={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.queryByRole('group', { name: 'Usuario principal' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Notas de voz' })).toBeInTheDocument();
  });
});
