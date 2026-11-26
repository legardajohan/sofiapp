import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminBillingPage } from './AdminBillingPage.js';
import { getEstadoIntegracion, probarConexionPagos } from '../../../api/admin-billing.js';
import type { IEstadoIntegracion } from '../types/index.js';

vi.mock('../../../api/admin-billing.js', () => ({
  getEstadoIntegracion: vi.fn(),
  probarConexionPagos: vi.fn(),
}));

const mockEstado = vi.mocked(getEstadoIntegracion);
const mockSonda = vi.mocked(probarConexionPagos);

const ESTADO: IEstadoIntegracion = {
  proveedor: 'wompi',
  entorno: 'sandbox',
  llaves: [
    { nombre: 'WOMPI_PUBLIC_KEY', presente: true, formatoValido: true, mascara: 'pub_test_…a1B2' },
    { nombre: 'WOMPI_PRIVATE_KEY', presente: true, formatoValido: true, mascara: 'prv_test_…9876' },
    { nombre: 'WOMPI_EVENTS_SECRET', presente: true, formatoValido: false, mascara: null },
    { nombre: 'WOMPI_INTEGRITY_SECRET', presente: false, formatoValido: false, mascara: null },
  ],
  urlEventos: 'https://api.sofiapp.test/api/webhooks/wompi',
  redirectUrl: 'https://app.sofiapp.test/billing/retorno',
};

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AdminBillingPage />
    </QueryClientProvider>,
  );
}

describe('AdminBillingPage (HU-BILL-01)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('muestra entorno, llaves con su estado y la URL de eventos', async () => {
    mockEstado.mockResolvedValue(ESTADO);
    renderPage();

    expect(await screen.findByText('Sandbox (pruebas)')).toBeInTheDocument();
    expect(screen.getByText('pub_test_…a1B2')).toBeInTheDocument();
    expect(screen.getByText('No corresponde al entorno')).toBeInTheDocument();
    expect(screen.getByText('Falta')).toBeInTheDocument();
    expect(screen.getByDisplayValue('https://api.sofiapp.test/api/webhooks/wompi')).toBeInTheDocument();
  });

  it('sin API_PUBLIC_URL avisa que la URL de eventos no está configurada', async () => {
    mockEstado.mockResolvedValue({ ...ESTADO, urlEventos: null });
    renderPage();
    expect(await screen.findByText('La URL de eventos no está configurada')).toBeInTheDocument();
  });

  it('en modo simulado lo advierte y no marca las llaves ausentes como error', async () => {
    mockEstado.mockResolvedValue({
      ...ESTADO,
      proveedor: 'stub',
      llaves: ESTADO.llaves.map((l) => ({ ...l, presente: false, formatoValido: false, mascara: null })),
    });
    renderPage();
    expect(await screen.findByText('Modo simulado')).toBeInTheDocument();
    expect(screen.queryByText('Falta')).not.toBeInTheDocument();
    expect(screen.getAllByText('Sin configurar').length).toBeGreaterThan(0);
  });

  it('Probar conexión: estado ok con la latencia', async () => {
    mockEstado.mockResolvedValue(ESTADO);
    mockSonda.mockResolvedValue({ ok: true, latenciaMs: 230, mensaje: 'Conexión correcta' });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /probar conexión/i }));
    expect(await screen.findByText(/Conexión correcta · 230 ms/)).toBeInTheDocument();
  });

  it('Probar conexión: muestra el mensaje fijo cuando la sonda falla', async () => {
    mockEstado.mockResolvedValue(ESTADO);
    mockSonda.mockResolvedValue({ ok: false, latenciaMs: 40, mensaje: 'Wompi rechazó las llaves' });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /probar conexión/i }));
    expect(await screen.findByText('Wompi rechazó las llaves')).toBeInTheDocument();
  });

  it('error al cargar: ofrece reintentar', async () => {
    mockEstado.mockRejectedValueOnce(new Error('red'));
    renderPage();
    expect(await screen.findByText('No pudimos cargar la integración')).toBeInTheDocument();

    mockEstado.mockResolvedValue(ESTADO);
    await userEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    await waitFor(() => expect(screen.getByText('Sandbox (pruebas)')).toBeInTheDocument());
  });
});
