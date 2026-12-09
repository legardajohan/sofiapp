import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminTenantsPage } from './AdminTenantsPage.js';
import {
  assignTenantPlan,
  createAdminTenant,
  getAdminTenants,
  getTenantSubscription,
  getTenantPrincipal,
  getTenantUsage,
  updateAdminTenant,
  resetTenantPrincipalPassword,
} from '../../../api/admin-tenants.js';
import { getAdminPlans } from '../../../api/admin-plans.js';
import { useAdminTenantsStore } from '../useAdminTenantsStore.js';
import type { ITenant, TenantsListResponse } from '../types/index.js';

// Mockeamos la capa de API para no tocar red ni el apiClient real.
vi.mock('../../../api/admin-tenants.js', () => ({
  getAdminTenants: vi.fn(),
  createAdminTenant: vi.fn(),
  updateAdminTenant: vi.fn(),
  updateAdminTenantStatus: vi.fn(),
  deleteAdminTenant: vi.fn(),
  assignTenantPlan: vi.fn(),
  changeTenantPlan: vi.fn(),
  getTenantSubscription: vi.fn(),
  getTenantUsage: vi.fn(),
  getTenantPrincipal: vi.fn(),
  resetTenantPrincipalPassword: vi.fn(),
}));

vi.mock('../../../api/admin-plans.js', () => ({
  getAdminPlans: vi.fn(() => Promise.resolve([])),
}));

const mockGetAdminTenants = vi.mocked(getAdminTenants);

function makeTenant(nombre: string, slug: string): ITenant {
  return {
    _id: `id-${slug}`,
    nombre,
    slug,
    contacto: { email: `${slug}@example.com`, telefono: '3001234567' },
    estado: 'activo',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function listResponse(tenants: ITenant[]): TenantsListResponse {
  return { data: tenants, total: tenants.length, page: 1, limit: 20 };
}

function renderPage(url = '/admin/tenants'): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={queryClient}>
        <AdminTenantsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  // Reinicia el store de Zustand entre tests (es un singleton de módulo).
  useAdminTenantsStore.setState({
    searchTerm: '',
    currentPage: 1,
    isModalOpen: false,
    tenantEditing: null,
  });
  mockGetAdminTenants.mockResolvedValue(listResponse([makeTenant('Acme Corp', 'acme')]));
});

describe('AdminTenantsPage — buscador de empresas', () => {
  it('no lanza la búsqueda mientras se teclea (no hay refetch por tecla)', async () => {
    renderPage();
    await screen.findByText('Acme Corp');
    expect(mockGetAdminTenants).toHaveBeenCalledTimes(1);

    const input = screen.getByPlaceholderText('Busca por nombre o slug y presiona enter');
    await userEvent.type(input, 'acme');

    // El texto tecleado no debe disparar peticiones adicionales.
    expect(mockGetAdminTenants).toHaveBeenCalledTimes(1);
    expect(mockGetAdminTenants).toHaveBeenLastCalledWith({ search: undefined, page: 1 });
  });

  it('mantiene el foco y el texto en el input mientras se escribe (regresión: "se sale del buscador")', async () => {
    renderPage();
    await screen.findByText('Acme Corp');

    const input = screen.getByPlaceholderText('Busca por nombre o slug y presiona enter') as HTMLInputElement;
    await userEvent.type(input, 'Empresa X');

    expect(input).toHaveValue('Empresa X');
    expect(input).toHaveFocus();
  });

  it('busca por nombre/slug al presionar Enter', async () => {
    mockGetAdminTenants
      .mockResolvedValueOnce(listResponse([makeTenant('Acme Corp', 'acme'), makeTenant('Beta SA', 'beta')]))
      .mockResolvedValueOnce(listResponse([makeTenant('Beta SA', 'beta')]));

    renderPage();
    await screen.findByText('Acme Corp');

    const input = screen.getByPlaceholderText('Busca por nombre o slug y presiona enter');
    await userEvent.type(input, 'beta{Enter}');

    await waitFor(() => {
      expect(mockGetAdminTenants).toHaveBeenLastCalledWith({ search: 'beta', page: 1 });
    });

    // Tras la búsqueda, el input conserva su valor y el foco (no se desmonta).
    expect(input).toHaveValue('beta');
    expect(input).toHaveFocus();
  });

  it('el botón Buscar dispara la búsqueda con el término tecleado', async () => {
    renderPage();
    await screen.findByText('Acme Corp');

    const input = screen.getByPlaceholderText('Busca por nombre o slug y presiona enter');
    await userEvent.type(input, 'acme');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    await waitFor(() => {
      expect(mockGetAdminTenants).toHaveBeenLastCalledWith({ search: 'acme', page: 1 });
    });
  });

  it('al vaciar el input (borrar el texto) restaura el listado completo sin Enter', async () => {
    mockGetAdminTenants
      .mockResolvedValueOnce(listResponse([makeTenant('Acme Corp', 'acme'), makeTenant('Beta SA', 'beta')]))
      .mockResolvedValueOnce(listResponse([makeTenant('Beta SA', 'beta')]))
      .mockResolvedValueOnce(listResponse([makeTenant('Acme Corp', 'acme'), makeTenant('Beta SA', 'beta')]));

    renderPage();
    await screen.findByText('Acme Corp');

    const input = screen.getByPlaceholderText('Busca por nombre o slug y presiona enter');
    // Se busca "beta" con Enter…
    await userEvent.type(input, 'beta{Enter}');
    await waitFor(() => {
      expect(mockGetAdminTenants).toHaveBeenLastCalledWith({ search: 'beta', page: 1 });
    });

    // …y al borrar todo el texto se vuelve a listar sin necesidad de presionar Enter.
    await userEvent.clear(input);
    await waitFor(() => {
      expect(mockGetAdminTenants).toHaveBeenLastCalledWith({ search: undefined, page: 1 });
    });
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
  });

  it('limpiar la búsqueda vuelve a listar todas las empresas', async () => {
    useAdminTenantsStore.setState({ searchTerm: 'beta' });
    renderPage();
    await screen.findByText('Acme Corp');

    // Con un término activo aparece el aviso de resultados y el botón "Ver todas".
    await userEvent.click(screen.getByRole('button', { name: 'Ver todas' }));

    await waitFor(() => {
      expect(mockGetAdminTenants).toHaveBeenLastCalledWith({ search: undefined, page: 1 });
    });
  });

  it('AUTH-05: restablece la contraseña del usuario principal de una empresa', async () => {
    mockGetAdminTenants.mockResolvedValue(listResponse([makeTenant('Acme Corp', 'acme')]));
    vi.mocked(getTenantPrincipal).mockResolvedValue({ id: 'u1', nombre: 'Pía Principal', email: 'pia@acme.com' });
    vi.mocked(resetTenantPrincipalPassword).mockResolvedValue();
    renderPage();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Restablecer la contraseña del usuario principal de Acme Corp' }),
    );
    expect(await screen.findByText('Pía Principal')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Contraseña nueva'), 'nueva-1234');
    await userEvent.type(screen.getByLabelText('Repite la contraseña nueva'), 'nueva-1234');
    await userEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
    await waitFor(() => expect(resetTenantPrincipalPassword).toHaveBeenCalledWith('id-acme', 'nueva-1234'));
  });
});

const PLAN_PRO = {
  _id: 'plan-1',
  nombre: 'Plan Pro',
  descripcion: null,
  activo: true,
  featured: false,
  precios: { mensual: '119000', trimestral: null, semestral: null, anual: '1190000' },
  limites: { usuarios: 5, administradores: 1, mensajesMes: 1000, leads: 500, campanasMes: 2 },
} as unknown as Awaited<ReturnType<typeof getAdminPlans>>[number];

const NO_SUBSCRIPTION = {
  estado: 'sin_plan',
  planId: null,
  planVersion: null,
  periodo: null,
  vigenciaDesde: null,
  vigenciaHasta: null,
  origen: null,
  activatedBy: null,
  activatedAt: null,
  planChangedBy: null,
  planChangedAt: null,
} as const;

describe('HU-SAAS-05 — activar o renovar y alta con plan', () => {
  const mockPlans = vi.mocked(getAdminPlans);
  const openEdit = async (): Promise<void> => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await screen.findByRole('button', { name: 'Activar plan' });
  };

  beforeEach(() => {
    mockPlans.mockResolvedValue([PLAN_PRO]);
    vi.mocked(getTenantUsage).mockReturnValue(new Promise(() => undefined));
    vi.mocked(getTenantSubscription).mockResolvedValue({ ...NO_SUBSCRIPTION });
  });

  it('el botón está deshabilitado hasta elegir una card y no se envía nada antes de confirmar', async () => {
    await openEdit();
    expect(screen.getByRole('button', { name: 'Activar plan' })).toBeDisabled();
    expect(screen.queryByRole('combobox', { name: 'Plan' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Plan Pro' }));
    expect(assignTenantPlan).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Activar plan' })).toBeEnabled();
  });

  it('al confirmar envía el periodo de la card elegida y muestra la vigencia', async () => {
    vi.mocked(assignTenantPlan).mockResolvedValue({
      ...makeTenant('Acme Corp', 'acme'),
      subscription: {
        ...NO_SUBSCRIPTION,
        estado: 'activa',
        planId: 'plan-1',
        periodo: 'mensual',
        vigenciaDesde: '2026-11-28T12:00:00.000Z',
        vigenciaHasta: '2026-12-28T12:00:00.000Z',
        origen: 'manual',
      },
    });
    await openEdit();
    await userEvent.click(screen.getByRole('radio', { name: 'Plan Pro' }));
    await userEvent.click(screen.getByRole('button', { name: 'Activar plan' }));
    await waitFor(() =>
      expect(assignTenantPlan).toHaveBeenCalledWith('id-acme', { planId: 'plan-1', period: 'mensual' }),
    );
    expect(await screen.findByText(/Vigente del .* al /)).toBeInTheDocument();
  });

  it('con suscripción activa el botón dice Renovar plan y muestra la vigencia actual', async () => {
    vi.mocked(getTenantSubscription).mockResolvedValue({
      ...NO_SUBSCRIPTION,
      estado: 'activa',
      planId: 'plan-1',
      periodo: 'anual',
      vigenciaDesde: '2026-01-01T12:00:00.000Z',
      vigenciaHasta: '2099-01-01T12:00:00.000Z',
      origen: 'manual',
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    expect(await screen.findByRole('button', { name: 'Renovar plan' })).toBeInTheDocument();
    expect(await screen.findByText(/El periodo se suma a la vigencia actual/)).toBeInTheDocument();
  });

  it('la edición no envía planId', async () => {
    await openEdit();
    vi.mocked(updateAdminTenant).mockResolvedValue(makeTenant('Acme Corp', 'acme'));
    await userEvent.click(screen.getByRole('button', { name: /guardar|actualizar/i }));
    await waitFor(() => expect(updateAdminTenant).toHaveBeenCalled());
    expect(vi.mocked(updateAdminTenant).mock.calls[0]?.[1]).not.toHaveProperty('planId');
  });

  it('signup sends adminUser without plan and shows the backend message if it fails', async () => {
    vi.mocked(createAdminTenant).mockRejectedValueOnce(
      Object.assign(new Error('x'), {
        isAxiosError: true,
        response: { data: { message: 'El slug ya está en uso.' } },
      }),
    );
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /nueva empresa/i }));
    await userEvent.type(await screen.findByLabelText('Nombre *', { selector: '#tenant-nombre' }), 'Nueva SA');
    await userEvent.type(screen.getByLabelText('Email contacto *'), 'n@n.com');
    await userEvent.type(screen.getByLabelText('Teléfono *'), '3001234567');
    await userEvent.type(screen.getByLabelText('Nombre *', { selector: '#tenant-admin-nombre' }), 'Ana');
    await userEvent.type(screen.getByLabelText('Email *'), 'ana@n.com');
    await userEvent.type(screen.getByLabelText('Contraseña *'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Crear empresa' }));
    await waitFor(() => expect(createAdminTenant).toHaveBeenCalled());
    const sent = vi.mocked(createAdminTenant).mock.calls[0]?.[0];
    expect(sent).not.toHaveProperty('plan');
    expect(sent?.adminUser.email).toBe('ana@n.com');
    expect(await screen.findByText('El slug ya está en uso.')).toBeInTheDocument();
  });
});

describe('AdminTenantsPage — deep link from the revenue panel', () => {
  it('seeds the search and opens the requested tenant once', async () => {
    mockGetAdminTenants.mockResolvedValue(listResponse([makeTenant('Acme Corp', 'acme')]));
    renderPage('/admin/tenants?search=acme&open=id-acme');
    expect(await screen.findByRole('heading', { name: 'Editar empresa' })).toBeInTheDocument();
    expect(mockGetAdminTenants).toHaveBeenCalledWith({ search: 'acme', page: 1 });
    expect(screen.getByPlaceholderText('Busca por nombre o slug y presiona enter')).toHaveValue('acme');
    expect(useAdminTenantsStore.getState().tenantEditing?._id).toBe('id-acme');
  });

  it('only applies the search when the tenant is not in the result', async () => {
    mockGetAdminTenants.mockResolvedValue(listResponse([makeTenant('Acme Corp', 'acme')]));
    renderPage('/admin/tenants?search=acme&open=id-other');
    await screen.findByText('Acme Corp');
    await waitFor(() => expect(mockGetAdminTenants).toHaveBeenCalledWith({ search: 'acme', page: 1 }));
    expect(screen.queryByRole('heading', { name: 'Editar empresa' })).not.toBeInTheDocument();
  });

  it('behaves as before without params', async () => {
    renderPage();
    await screen.findByText('Acme Corp');
    expect(screen.queryByRole('heading', { name: 'Editar empresa' })).not.toBeInTheDocument();
    expect(mockGetAdminTenants).toHaveBeenLastCalledWith({ search: undefined, page: 1 });
  });
});
