import { PortalHost } from '@rn-primitives/portal';
import { applyCampaignProgress, createApiError } from '@sofiapp/api-client';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { campaignsApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { campaign, campaignDetail, metrics } from './__fakes__/campaign-fixtures';
import { CampaignDetail } from './campaign-detail';
import { CampaignsScreen } from './campaigns-screen';

// MOB-16 criteria 1–8: list, detail, control actions with confirmation, reschedule with the
// sending-hours notice, live progress, no money on screen, and access by role.

const mockRouter = { push: jest.fn(), navigate: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/api', () => ({
  campaignsApi: {
    list: jest.fn(),
    get: jest.fn(),
    metrics: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    cancel: jest.fn(),
    reschedule: jest.fn(),
  },
}));

const api = jest.mocked(campaignsApi);

function signIn(withRole = true): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      email: 'ana@empresa.co',
      rol: 'admin',
      ...(withRole ? { rolEmpresa: 'administrador' as const } : {}),
      tenantId: 't1',
      esPrincipal: false,
      puedeGestionarAdministradores: false,
    },
  });
}

async function renderIn(children: React.ReactElement, client = testQueryClient()): Promise<void> {
  await render(
    <TestProviders client={client}>
      {children}
      <PortalHost />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  signIn();
  api.list.mockResolvedValue({ data: [campaign()], page: 1, limit: 20, total: 1 });
  api.get.mockResolvedValue(campaignDetail());
  api.metrics.mockResolvedValue(metrics());
});

describe('CampaignsScreen', () => {
  it('lists each campaign with its state and progress, and opens it', async () => {
    await renderIn(<CampaignsScreen />);
    expect(await screen.findByText('Promo diciembre')).toBeOnTheScreen();
    const row = within(screen.getByTestId('campaign-c1'));
    expect(row.getByText('Enviando')).toBeOnTheScreen();
    expect(row.getByText('100 de 200 procesados')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('campaign-c1'));
    expect(mockRouter.push).toHaveBeenCalledWith('/campaigns/c1');
  });

  it('filters by state', async () => {
    await renderIn(<CampaignsScreen />);
    await screen.findByText('Promo diciembre');
    api.list.mockResolvedValue({ data: [], page: 1, limit: 20, total: 0 });
    await fireEvent.press(screen.getByTestId('campaigns-filter-pausada'));
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ estado: 'pausada' })));
    expect(await screen.findByText('No hay campañas en este estado')).toBeOnTheScreen();
  });

  it('says where campaigns are created when there are none', async () => {
    api.list.mockResolvedValue({ data: [], page: 1, limit: 20, total: 0 });
    await renderIn(<CampaignsScreen />);
    expect(await screen.findByText('Aún no tienes campañas')).toBeOnTheScreen();
  });

  it('shows the waiting-for-hours badge for a held campaign', async () => {
    api.list.mockResolvedValue({
      data: [campaign({ retenidaHasta: '2026-12-15T13:00:00.000Z' })],
      page: 1,
      limit: 20,
      total: 1,
    });
    await renderIn(<CampaignsScreen />);
    expect(await screen.findByText('Esperando horario')).toBeOnTheScreen();
  });

  it('explains a 403 and asks nothing without a company role', async () => {
    api.list.mockRejectedValue(createApiError(403, { message: 'No autorizado' }));
    await renderIn(<CampaignsScreen />);
    expect(await screen.findByText('Las campañas no están disponibles para tu rol')).toBeOnTheScreen();

    jest.clearAllMocks();
    signIn(false);
    await renderIn(<CampaignsScreen />);
    expect(screen.getAllByText('Las campañas no están disponibles para tu rol').length).toBeGreaterThan(0);
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('CampaignDetail', () => {
  it('shows audience, progress, metrics with rates and the daily activity, and no money', async () => {
    await renderIn(<CampaignDetail id="c1" />);
    expect(await screen.findByText('Mensajes enviados en los últimos 7 días')).toBeOnTheScreen();
    expect(screen.getByText('Campaña promo')).toBeOnTheScreen();
    expect(screen.getByText('Pendientes')).toBeOnTheScreen();
    expect(await screen.findByText('Leídos')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Leídos: 40, 50.*de los entregados$/)).toBeOnTheScreen();
    expect(screen.getByText('Actividad diaria')).toBeOnTheScreen();
    expect(screen.getAllByText('60').length).toBeGreaterThan(0);
    expect(api.metrics).toHaveBeenCalledWith('c1');
    // D9: the Meta tier, daily limit or any cost never shows.
    expect(screen.queryByText(/1\.?000 al día|límite|cupo|precio|costo|\bplan(es)?\b/i)).toBeNull();
  });

  it('pauses after confirming', async () => {
    api.pause.mockResolvedValue({ ...campaign(), estado: 'pausada' });
    await renderIn(<CampaignDetail id="c1" />);
    await fireEvent.press(await screen.findByTestId('campaign-pause'));
    expect(await screen.findByText('¿Pausar «Promo diciembre»?')).toBeOnTheScreen();
    expect(api.pause).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(api.pause).toHaveBeenCalledWith('c1'));
  });

  it('resumes a paused campaign after confirming', async () => {
    api.get.mockResolvedValue(campaignDetail({ estado: 'pausada' }));
    api.resume.mockResolvedValue({ ...campaign(), estado: 'en_curso' });
    await renderIn(<CampaignDetail id="c1" />);
    expect(screen.queryByTestId('campaign-pause')).toBeNull();
    await fireEvent.press(await screen.findByTestId('campaign-resume'));
    await fireEvent.press(await screen.findByTestId('confirm-action'));
    await waitFor(() => expect(api.resume).toHaveBeenCalledWith('c1'));
  });

  it('cancels after a destructive confirmation and explains a 409', async () => {
    api.cancel.mockRejectedValue(createApiError(409, { message: 'La campaña ya terminó' }));
    await renderIn(<CampaignDetail id="c1" />);
    await fireEvent.press(await screen.findByTestId('campaign-cancel'));
    expect(await screen.findByText(/no se podrá reanudar/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('La campaña cambió mientras tanto', 'Ya la actualizamos: revisa su estado.'),
    );
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('asks no metrics for a draft', async () => {
    api.get.mockResolvedValue(campaignDetail({ estado: 'borrador', iniciadaAt: null }));
    await renderIn(<CampaignDetail id="c1" />);
    await screen.findByText('Audiencia');
    expect(screen.queryByText('Métricas')).toBeNull();
    expect(api.metrics).not.toHaveBeenCalled();
  });

  it('offers no actions for a finished campaign', async () => {
    api.get.mockResolvedValue(campaignDetail({ estado: 'completada' }));
    await renderIn(<CampaignDetail id="c1" />);
    await screen.findByText('Promo diciembre');
    for (const id of ['campaign-pause', 'campaign-resume', 'campaign-cancel', 'campaign-reschedule']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });

  it('moves the bar with campaign:progress', async () => {
    const client = testQueryClient();
    await renderIn(<CampaignDetail id="c1" />, client);
    expect(await screen.findByText('100 de 200 procesados')).toBeOnTheScreen();
    await act(async () => {
      applyCampaignProgress(client, {
        campaignId: 'c1',
        estado: 'en_curso',
        totales: { destinatarios: 200, enviados: 150, entregados: 120, fallidos: 10, omitidos: 0 },
        retenidaHasta: null,
      });
    });
    expect(await screen.findByText('160 de 200 procesados')).toBeOnTheScreen();
  });

  describe('reschedule', () => {
    const scheduled = campaignDetail({
      estado: 'programada',
      programadaPara: '2099-01-05T15:00:00.000Z',
      iniciadaAt: null,
      totales: { destinatarios: 0, enviados: 0, entregados: 0, fallidos: 0, omitidos: 0 },
    });

    beforeEach(() => api.get.mockResolvedValue(scheduled));

    it('sends the new moment', async () => {
      api.reschedule.mockResolvedValue(scheduled);
      await renderIn(<CampaignDetail id="c1" />);
      await fireEvent.press(await screen.findByTestId('campaign-reschedule'));
      await fireEvent.press(screen.getByTestId('reschedule-day'));
      await fireEvent(screen.getByTestId('reschedule-day-picker'), 'valueChange', {}, new Date(2099, 0, 6));
      await fireEvent.press(screen.getByTestId('reschedule-submit'));
      await waitFor(() => expect(api.reschedule).toHaveBeenCalledTimes(1));
      const [id, changes] = api.reschedule.mock.calls[0]!;
      expect(id).toBe('c1');
      expect(new Date(changes.programadaPara!).getDate()).toBe(6);
    });

    it('shows the sending-hours notice on a 422 and fills in the next opening', async () => {
      const opening = new Date(2099, 0, 7, 8, 0);
      api.reschedule.mockRejectedValue(
        createApiError(422, { message: 'Fuera de horario', siguienteApertura: opening.toISOString() }),
      );
      await renderIn(<CampaignDetail id="c1" />);
      await fireEvent.press(await screen.findByTestId('campaign-reschedule'));
      await fireEvent.press(screen.getByTestId('reschedule-day'));
      await fireEvent(screen.getByTestId('reschedule-day-picker'), 'valueChange', {}, new Date(2099, 0, 6));
      await fireEvent.press(screen.getByTestId('reschedule-submit'));
      expect(
        await screen.findByText('A esa hora no salen campañas: está fuera del horario de envío de tu empresa.'),
      ).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('reschedule-use-opening'));
      expect(screen.queryByTestId('reschedule-outside-hours')).toBeNull();
      api.reschedule.mockResolvedValue(scheduled);
      await fireEvent.press(screen.getByTestId('reschedule-submit'));
      await waitFor(() => expect(api.reschedule).toHaveBeenCalledTimes(2));
      expect(api.reschedule.mock.calls[1]![1].programadaPara).toBe(opening.toISOString());
    });

    it('does not send a moment less than 2 minutes ahead', async () => {
      await renderIn(<CampaignDetail id="c1" />);
      await fireEvent.press(await screen.findByTestId('campaign-reschedule'));
      await fireEvent.press(screen.getByTestId('reschedule-day'));
      await fireEvent(screen.getByTestId('reschedule-day-picker'), 'valueChange', {}, new Date(2020, 0, 6));
      expect(screen.getByText('Elige una hora al menos 2 minutos en el futuro.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('reschedule-submit'));
      expect(api.reschedule).not.toHaveBeenCalled();
    });
  });
});
