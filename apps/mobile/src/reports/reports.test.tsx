import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import { rangeForPreset } from '@sofiapp/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { inboxApi, reportsApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { advisorActivity, advisorReport, handoffRate, peakHours, topProducts } from './__fakes__/report-fixtures';
import { AdvisorsScreen } from './advisors/advisors-screen';
import { HandoffScreen } from './handoff/handoff-screen';
import { useReportPeriod } from './period.store';
import { PeakHoursScreen } from './peak-hours/peak-hours-screen';
import { ReportsIndex } from './reports-index';
import { TopProductsScreen } from './top-products/top-products-screen';

// MOB-17: the four reports with data, empty and error; the shared period; the role filters; the
// sortable cards; the values as text; and access by role.

const mockRouter = { push: jest.fn(), navigate: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/api', () => ({
  reportsApi: { byAdvisor: jest.fn(), advisorActivity: jest.fn(), handoffRate: jest.fn(), topProducts: jest.fn(), peakHours: jest.fn() },
  inboxApi: { listTenantUsers: jest.fn() },
}));

const api = jest.mocked(reportsApi);
const inbox = jest.mocked(inboxApi);
const COORD = '0123456789abcdef01234567';

function signIn(withRole = true): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Carla',
      email: 'carla@empresa.co',
      rol: 'admin',
      ...(withRole ? { rolEmpresa: 'coordinador' as const } : {}),
      tenantId: 't1',
      esPrincipal: false,
      puedeGestionarAdministradores: false,
    },
  });
}

async function renderIn(children: React.ReactElement): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      {children}
      <PortalHost />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  signIn();
  useReportPeriod.setState({ preset: '30d', from: '', to: '' });
  api.byAdvisor.mockResolvedValue(advisorReport());
  api.advisorActivity.mockResolvedValue(advisorActivity());
  api.handoffRate.mockResolvedValue(handoffRate());
  api.topProducts.mockResolvedValue(topProducts());
  api.peakHours.mockResolvedValue(peakHours());
  inbox.listTenantUsers.mockImplementation(async (params?: { active?: boolean }) =>
    (params?.active === false
      ? [{ id: 'a2', nombre: 'Bruno Díaz', rolEmpresa: 'asesor', activo: false, esPrincipal: false, coordinadorId: null }]
      : [
          { id: 'a1', nombre: 'Ana Ruiz', rolEmpresa: 'asesor', activo: true, esPrincipal: false, coordinadorId: COORD },
          { id: COORD, nombre: 'Carla', rolEmpresa: 'coordinador', activo: true, esPrincipal: false, coordinadorId: null },
        ]) as never,
  );
});

describe('Reports index', () => {
  it('opens each report', async () => {
    await renderIn(<ReportsIndex />);
    await fireEvent.press(screen.getByTestId('report-peak-hours'));
    expect(mockRouter.push).toHaveBeenCalledWith('/reports/peak-hours');
  });

  it('explains the reports are not available without a reports role', async () => {
    signIn(false);
    await renderIn(<ReportsIndex />);
    expect(screen.getByText('Los reportes no están disponibles para tu rol')).toBeOnTheScreen();
  });
});

describe('Period', () => {
  it('asks for the last 30 days by default, and the chosen preset is shared by every report', async () => {
    await renderIn(<HandoffScreen />);
    await screen.findByText('Tasa de escalamiento');
    expect(api.handoffRate).toHaveBeenCalledWith(rangeForPreset('30d', new Date()));

    await fireEvent.press(screen.getByTestId('period-7d'));
    await waitFor(() => expect(api.handoffRate).toHaveBeenLastCalledWith(rangeForPreset('7d', new Date())));
    expect(useReportPeriod.getState().preset).toBe('7d');
  });

  it('opens another report with the period already chosen', async () => {
    useReportPeriod.setState({ preset: 'mes' });
    await renderIn(<PeakHoursScreen />);
    await screen.findByText('Hora pico');
    expect(api.peakHours).toHaveBeenCalledWith(rangeForPreset('mes', new Date()));
  });

  it('sends the custom range, and never an inverted one', async () => {
    await renderIn(<TopProductsScreen />);
    await screen.findByText('Ranking de productos');
    await fireEvent.press(screen.getByTestId('period-personalizado'));
    await fireEvent.press(screen.getByTestId('period-from'));
    await fireEvent(screen.getByTestId('period-from-picker'), 'valueChange', {}, new Date(2026, 11, 10));
    await waitFor(() => expect(api.topProducts).toHaveBeenLastCalledWith(expect.objectContaining({ desde: '2026-12-10' })));

    await fireEvent.press(screen.getByTestId('period-to'));
    await fireEvent(screen.getByTestId('period-to-picker'), 'valueChange', {}, new Date(2026, 11, 1));
    expect(await screen.findByText(/La fecha final es anterior a la inicial/)).toBeOnTheScreen();
    expect(api.topProducts).not.toHaveBeenCalledWith(expect.objectContaining({ desde: '2026-12-10', hasta: '2026-12-01' }));
  });
});

describe('Productivity', () => {
  it('shows the KPIs, the bars and the active time with their values as text', async () => {
    await renderIn(<AdvisorsScreen />);
    expect(await screen.findByText('Ventas cerradas')).toBeOnTheScreen();
    expect(screen.getByText(/de las conversaciones atendidas/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Ana Ruiz: 40 atendidas, 10 ventas')).toBeOnTheScreen();
    await screen.findByLabelText('Ana Ruiz: 1 h 30 min');
    expect(screen.getByLabelText('Bruno Díaz: 1 h')).toBeOnTheScreen();
  });

  it('switches the bars to the close rate', async () => {
    await renderIn(<AdvisorsScreen />);
    await screen.findByText('Ventas cerradas');
    await fireEvent.press(screen.getByTestId('bars-view-tasa'));
    expect(screen.getByLabelText(/Ana Ruiz: tasa de cierre 25/)).toBeOnTheScreen();
  });

  it('sends the «who» filter as `grupo`', async () => {
    await renderIn(<AdvisorsScreen />);
    await screen.findByText('Ventas cerradas');
    await fireEvent.press(screen.getByTestId('who-filter'));
    await fireEvent.press(await screen.findByTestId('who-filter-rol:asesor'));
    await waitFor(() => expect(api.byAdvisor).toHaveBeenLastCalledWith(expect.objectContaining({ grupo: 'rol:asesor' })));
  });

  it('sorts the cards and filters them locally', async () => {
    await renderIn(<AdvisorsScreen />);
    await screen.findByTestId('advisor-card-a1');
    const order = (): string[] =>
      screen.getAllByTestId(/^advisor-card-a\d$/).map((n) => String(n.props.testID));
    expect(order()).toEqual(['advisor-card-a1', 'advisor-card-a2']);

    await fireEvent.press(screen.getByTestId('cards-sort'));
    await fireEvent.press(screen.getByTestId('sort-asc'));
    await fireEvent.press(screen.getByTestId('sort-done'));
    expect(order()).toEqual(['advisor-card-a2', 'advisor-card-a1']);

    const calls = api.byAdvisor.mock.calls.length;
    await fireEvent.press(screen.getByTestId('cards-filter'));
    await fireEvent.press(await screen.findByTestId(new RegExp(`^cards-filter-equipo:${COORD}`)));
    await fireEvent.press(screen.getByTestId('cards-filter-done'));
    expect(order()).toEqual(['advisor-card-a1']);
    expect(screen.queryByText('Sin asesor asignado')).toBeNull();
    expect(api.byAdvisor.mock.calls.length).toBe(calls);
  });

  it('marks the inactive people and shows the unassigned and the total', async () => {
    await renderIn(<AdvisorsScreen />);
    const card = within(await screen.findByTestId('advisor-card-a2'));
    expect(card.getByText('Inactivo')).toBeOnTheScreen();
    expect(screen.getByText('Sin asesor asignado')).toBeOnTheScreen();
    expect(screen.getByTestId('advisor-card-total')).toBeOnTheScreen();
  });

  it('says why when the role has no access (403)', async () => {
    api.byAdvisor.mockRejectedValue(createApiError(403, { message: 'No autorizado' }));
    await renderIn(<AdvisorsScreen />);
    expect(await screen.findByText('Los reportes no están disponibles para tu rol')).toBeOnTheScreen();
  });
});

describe('Handoff', () => {
  it('shows the proportion and the reasons as text', async () => {
    await renderIn(<HandoffScreen />);
    expect(await screen.findByLabelText(/^Resueltas por Sofi: 75 conversaciones, 75,0\s?%$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Transferidas a un asesor: 25 conversaciones, 25,0\s?%$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/: 15 conversaciones, 60,0\s?%$/)).toBeOnTheScreen();
  });

  it('is empty when Sofi handled nothing', async () => {
    api.handoffRate.mockResolvedValue(
      handoffRate({ conversacionesIa: 0, transferidas: 0, resueltasPorIa: 0, handoffsRegistrados: 0, tasaEscalamiento: 0, transferidasPorMotivo: [] }),
    );
    await renderIn(<HandoffScreen />);
    expect(await screen.findByText('Sofi no atendió conversaciones en este periodo.')).toBeOnTheScreen();
    expect(screen.getByText('Sofi no transfirió conversaciones en este periodo.')).toBeOnTheScreen();
  });

  it('offers a retry after an error', async () => {
    // The hook retries twice by itself before showing the error.
    api.handoffRate.mockRejectedValue(new Error('network'));
    await renderIn(<HandoffScreen />);
    const retry = await screen.findByText('Reintentar', {}, { timeout: 8000 });
    api.handoffRate.mockResolvedValue(handoffRate());
    await fireEvent.press(retry);
    expect(await screen.findByText('Tasa de escalamiento')).toBeOnTheScreen();
  });
});

describe('Top products', () => {
  it('ranks the products, flags the retired one and changes the top', async () => {
    await renderIn(<TopProductsScreen />);
    expect(await screen.findByLabelText(/^Curso Pre-ICFES: 60 conversaciones/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Simulacro: 30 conversaciones.*Ya no está en tu base de conocimiento/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('top-5'));
    await waitFor(() => expect(api.topProducts).toHaveBeenLastCalledWith(expect.objectContaining({ top: 5 })));
  });

  it('explains the missing catalog', async () => {
    api.topProducts.mockResolvedValue(topProducts({ catalogoDisponible: false, ranking: [] }));
    await renderIn(<TopProductsScreen />);
    expect(await screen.findByText(/Carga tus productos/)).toBeOnTheScreen();
  });
});

describe('Peak hours', () => {
  it('shows the peak, the zone and every slot as text', async () => {
    await renderIn(<PeakHoursScreen />);
    expect(await screen.findByText(/Horas en tu zona: America\/Bogota/)).toBeOnTheScreen();
    // One peak hour and one peak day, each marked and read with its two numbers apart.
    expect(screen.getAllByText('Pico').length).toBe(2);
    expect(screen.getAllByLabelText(/, pico: \d+ recibidos, \d+ enviados$/).length).toBe(2);
    expect(screen.queryByText(/ · /)).toBeNull();
    // The chart is hidden from the screen reader: its values are the list above.
    expect(screen.getByTestId('peak-hours-chart', { includeHiddenElements: true })).toBeTruthy();
  });

  it('is empty without messages', async () => {
    api.peakHours.mockResolvedValue(
      peakHours({ totales: { mensajes: 0, entrantes: 0, salientes: 0 }, pico: null, diaPico: null }),
    );
    await renderIn(<PeakHoursScreen />);
    expect(await screen.findAllByText('No hubo mensajes en este periodo.')).toHaveLength(2);
  });
});
