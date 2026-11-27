import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RequirePrincipal } from '@/components/RequirePrincipal';
import { navGroupsForRole } from '@/components/layout/nav-config';
import { useAuthStore } from '@/stores/authStore';
import { FiscalProfileForm } from './components/FiscalProfileForm.js';
import { validarPerfil } from './lib/validar-perfil.js';
import { LegalAcceptance } from './components/LegalAcceptance.js';
import { BillingReturnPage } from './pages/BillingReturnPage.js';
import { calcularDvNit, esDvValido } from './lib/nit-dv.js';
import { fetchEstadoIntento } from './api.js';
import { todasAceptadas, useCheckoutStore } from './useCheckoutStore.js';
import type { IIntentoEstado, IPerfilFiscalEstado, ITerminos, PerfilFiscalForm } from './types/index.js';

vi.mock('./api.js', () => ({
  fetchEstadoIntento: vi.fn(),
  fetchSuscripcion: vi.fn(),
  fetchPlanes: vi.fn(),
  fetchPerfilFiscal: vi.fn(),
  updatePerfilFiscal: vi.fn(),
  fetchTerminos: vi.fn(),
  crearIntento: vi.fn(),
  fetchPagos: vi.fn(),
}));

const REF = 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA';

const PERFIL_VACIO: IPerfilFiscalEstado = {
  completo: false,
  perfil: {
    tipoDocumento: 'NIT',
    numeroDocumento: '800197268',
    dv: null,
    razonSocial: '',
    correoFacturacion: '',
    telefono: '',
    direccion: '',
    departamento: '',
    municipio: '',
    responsabilidadesFiscales: ['R-99-PN'],
    actualizadoEn: null,
  },
};

const TERMINOS: ITerminos = {
  wompi: {
    aceptacion: { token: 'a', urlTerminos: 'https://wompi.test/terminos' },
    datosPersonales: { token: 'b', urlPolitica: 'https://wompi.test/datos' },
  },
  sofiapp: [
    { tipo: 'terminos', titulo: 'Términos', url: 'https://sofi.test/t', version: '2026-11' },
    { tipo: 'privacidad', titulo: 'Privacidad', url: 'https://sofi.test/p', version: '2026-11' },
    { tipo: 'tratamiento', titulo: 'Datos', url: 'https://sofi.test/d', version: '2026-11' },
  ],
};

function intento(estado: IIntentoEstado['estado']): IIntentoEstado {
  return {
    reference: REF,
    estado,
    periodo: 'trimestral',
    plan: { id: 'p1', nombre: 'Plan Pro' },
    totalCop: '321300.00',
    finalizadoEn: estado === 'PENDIENTE' ? null : '2026-11-27T12:00:00.000Z',
  };
}

function conProveedores(ui: React.ReactElement, ruta = '/'): React.ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[ruta]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('nit-dv (frontend)', () => {
  it('usa la misma regla que el backend', () => {
    expect(calcularDvNit('800197268')).toBe('4');
    expect(calcularDvNit('890903938')).toBe('8');
    expect(esDvValido('800197268', '4')).toBe(true);
    expect(esDvValido('800197268', '9')).toBe(false);
    expect(calcularDvNit('abc')).toBeNull();
  });
});

describe('RequirePrincipal y el menú (CA 14)', () => {
  afterEach(() => useAuthStore.setState({ user: null, status: 'unauthenticated' }));

  function montar(): void {
    render(
      conProveedores(
        <Routes>
          <Route
            path="/facturacion"
            element={
              <RequirePrincipal>
                <p>Pantalla de facturación</p>
              </RequirePrincipal>
            }
          />
          <Route path="/" element={<p>Inicio</p>} />
        </Routes>,
        '/facturacion',
      ),
    );
  }

  it('un admin que no es principal es redirigido', () => {
    useAuthStore.setState({ user: { sub: '1', rol: 'admin', rolEmpresa: 'administrador', esPrincipal: false } });
    montar();
    expect(screen.getByText('Inicio')).toBeInTheDocument();
    expect(screen.queryByText('Pantalla de facturación')).not.toBeInTheDocument();
  });

  it('el principal entra', () => {
    useAuthStore.setState({ user: { sub: '1', rol: 'admin', rolEmpresa: 'administrador', esPrincipal: true } });
    montar();
    expect(screen.getByText('Pantalla de facturación')).toBeInTheDocument();
  });

  it('el ítem "Facturación" solo aparece para el principal', () => {
    const items = (esPrincipal: boolean): string[] =>
      navGroupsForRole('admin', 'administrador', esPrincipal)
        .flatMap((g) => g.items)
        .map((i) => i.label);
    expect(items(true)).toContain('Facturación');
    expect(items(false)).not.toContain('Facturación');
    expect(navGroupsForRole('admin', 'administrador').flatMap((g) => g.items.map((i) => i.label))).not.toContain(
      'Facturación',
    );
  });
});

describe('FiscalProfileForm (CA 15)', () => {
  it('valida el DV en línea: sin DV, con DV malo y con DV correcto', async () => {
    const user = userEvent.setup();
    render(conProveedores(<FiscalProfileForm estado={PERFIL_VACIO} guardando={false} onGuardar={vi.fn()} />));

    const dv = screen.getByLabelText('DV');
    await user.click(dv);
    await user.tab();
    expect(screen.getByText('Falta el dígito de verificación')).toBeInTheDocument();

    await user.type(dv, '9');
    expect(screen.getByText('El dígito de verificación no coincide con el NIT')).toBeInTheDocument();

    await user.clear(dv);
    await user.type(dv, '4');
    expect(screen.queryByText(/dígito de verificación/)).not.toBeInTheDocument();
  });

  it('no envía mientras haya errores y envía el perfil válido sin errores', async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn();
    render(conProveedores(<FiscalProfileForm estado={PERFIL_VACIO} guardando={false} onGuardar={onGuardar} />));

    await user.click(screen.getByRole('button', { name: 'Guardar datos' }));
    expect(onGuardar).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe la razón social o el nombre')).toBeInTheDocument();

    await user.type(screen.getByLabelText('DV'), '4');
    await user.type(screen.getByLabelText('Razón social o nombre completo'), 'Empresa SAS');
    await user.type(screen.getByLabelText('Correo de facturación'), 'f@empresa.co');
    await user.type(screen.getByLabelText('Teléfono'), '3001234567');
    await user.type(screen.getByLabelText('Dirección'), 'Calle 1 # 2-3');
    await user.type(screen.getByLabelText('Departamento'), 'Antioquia');
    await user.type(screen.getByLabelText('Municipio'), 'Medellín');
    await user.click(screen.getByRole('button', { name: 'Guardar datos' }));

    expect(onGuardar).toHaveBeenCalledTimes(1);
    expect(onGuardar.mock.calls[0]?.[0]).toMatchObject({ tipoDocumento: 'NIT', numeroDocumento: '800197268', dv: '4' });
  });

  it('una CC no lleva DV', () => {
    const cc: PerfilFiscalForm = {
      ...PERFIL_VACIO.perfil,
      tipoDocumento: 'CC',
      numeroDocumento: '1020304050',
      dv: null,
    };
    expect(validarPerfil(cc).dv).toBeUndefined();
    expect(validarPerfil(cc).numeroDocumento).toBeUndefined();
  });
});

describe('LegalAcceptance (CA 15)', () => {
  beforeEach(() => useCheckoutStore.getState().reiniciar());

  it('exige los 4 checkboxes', async () => {
    const user = userEvent.setup();
    render(conProveedores(<LegalAcceptance terminos={TERMINOS} />));
    const cajas = screen.getAllByRole('checkbox');
    expect(cajas).toHaveLength(4);

    for (const caja of cajas.slice(0, 3)) await user.click(caja);
    expect(todasAceptadas(useCheckoutStore.getState().aceptaciones)).toBe(false);

    await user.click(cajas[3] as HTMLElement);
    expect(todasAceptadas(useCheckoutStore.getState().aceptaciones)).toBe(true);
  });

  it('cada aceptación enlaza al documento', () => {
    render(conProveedores(<LegalAcceptance terminos={TERMINOS} />));
    expect(screen.getByRole('link', { name: 'Términos y Condiciones' })).toHaveAttribute('href', 'https://sofi.test/t');
    expect(screen.getByRole('link', { name: /términos y condiciones de Wompi/ })).toHaveAttribute(
      'href',
      'https://wompi.test/terminos',
    );
  });
});

describe('BillingReturnPage (CA 16)', () => {
  const mockEstado = vi.mocked(fetchEstadoIntento);

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockEstado.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const montar = (): void => {
    render(conProveedores(<BillingReturnPage />, `/settings/facturacion/retorno?ref=${REF}`));
  };

  it.each([
    ['APROBADO', 'Pago aprobado; tu plan se activará en breve.'],
    ['EXPIRADO', 'Pasó el tiempo para completar el pago. Inicia uno nuevo cuando quieras.'],
  ] as const)('%s muestra su mensaje', async (estado, texto) => {
    mockEstado.mockResolvedValue(intento(estado));
    montar();
    expect(await screen.findByText(texto)).toBeInTheDocument();
  });

  it.each(['RECHAZADO', 'ERROR'] as const)('%s ofrece "Intentar de nuevo"', async (estado) => {
    mockEstado.mockResolvedValue(intento(estado));
    montar();
    expect(await screen.findByRole('button', { name: 'Intentar de nuevo' })).toBeInTheDocument();
  });

  it('hace polling cada 3 s mientras está pendiente y se detiene en un estado terminal', async () => {
    mockEstado
      .mockResolvedValueOnce(intento('PENDIENTE'))
      .mockResolvedValueOnce(intento('PENDIENTE'))
      .mockResolvedValue(intento('APROBADO'));
    montar();

    expect(await screen.findByText('Verificando tu pago')).toBeInTheDocument();
    expect(mockEstado).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    expect(mockEstado).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    await waitFor(() => expect(screen.getByText(/Pago aprobado; tu plan se activará/)).toBeInTheDocument());
    const llamadas = mockEstado.mock.calls.length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(mockEstado).toHaveBeenCalledTimes(llamadas);
  });

  it('a los 2 minutos avisa que seguimos verificando y baja el ritmo a 15 s', async () => {
    mockEstado.mockResolvedValue(intento('PENDIENTE'));
    montar();
    expect(await screen.findByText('Verificando tu pago')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(121_000);
    });
    expect(screen.getByText('Seguimos verificando tu pago')).toBeInTheDocument();

    const antes = mockEstado.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    // Con ritmo de 15 s, 10 s no alcanzan para otra consulta.
    expect(mockEstado.mock.calls.length).toBeLessThanOrEqual(antes + 1);
  });

  it('sin referencia válida no consulta nada', () => {
    render(conProveedores(<BillingReturnPage />, '/settings/facturacion/retorno?ref=basura'));
    expect(screen.getByText('No encontramos tu pago')).toBeInTheDocument();
    expect(mockEstado).not.toHaveBeenCalled();
  });
});
