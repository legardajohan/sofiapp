import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { useToast } from '@/components/toast';
import { conversation, page } from '@/inbox/__fakes__/inbox-fixtures';
import { conversationActionsApi, inboxApi, leadsApi } from '@/lib/api';
import { PipelineBoard } from '@/pipeline/pipeline-screen';
import { TestProviders, testQueryClient } from '@/test-utils';
import { LIGHTS, STAGES, board, lead, listItem } from './__fakes__/lead-fixtures';
import { useLeadFiltersStore } from './hooks';
import { LeadDetail } from './lead-detail';
import { LeadsList } from './leads-list';
import { LeadsTab } from './leads-tab';
import { NewLeadScreen } from './new-lead/new-lead-screen';

// MOB-14 criteria 1–6: search, filters, create, edit stage and traffic light, delete with a reason,
// move on the board (optimistic, rolled back on error), and read-only offline.

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/api', () => ({
  leadsApi: {
    list: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    moveStage: jest.fn(),
    setTrafficLight: jest.fn(),
    trafficLightHistory: jest.fn(),
    remove: jest.fn(),
    pipeline: jest.fn(),
    listTrafficLights: jest.fn(),
  },
  conversationActionsApi: { listStages: jest.fn() },
  inboxApi: { listConversations: jest.fn(), listTags: jest.fn(), listTenantUsers: jest.fn() },
}));

const api = jest.mocked(leadsApi);
const actions = jest.mocked(conversationActionsApi);
const inbox = jest.mocked(inboxApi);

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
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  onlineManager.setOnline(true);
  useLeadFiltersStore.setState({ list: {}, board: {} });
  api.list.mockResolvedValue(page([listItem()]));
  api.get.mockResolvedValue(lead());
  api.trafficLightHistory.mockResolvedValue(page([]));
  api.listTrafficLights.mockResolvedValue(LIGHTS);
  api.pipeline.mockResolvedValue(board());
  // "Load more" of a stage reads `/leads?estado=`: each stage answers with its own leads.
  api.list.mockImplementation(async (params) =>
    params.estado ? { ...page(board().columnas.find((c) => c.etapa.key === params.estado)?.leads ?? []), limit: 20 } : page([listItem()]),
  );
  actions.listStages.mockResolvedValue(STAGES);
  inbox.listTags.mockResolvedValue([]);
  inbox.listTenantUsers.mockResolvedValue([]);
});

afterAll(() => onlineManager.setOnline(true));

/** The network changes outside React: inside `act`, so the banners and the buttons re-render. */
async function setOnline(online: boolean): Promise<void> {
  await act(async () => {
    onlineManager.setOnline(online);
  });
}

describe('Lead list', () => {
  it('shows each lead with its stage and opens it', async () => {
    await renderIn(<LeadsList />);
    const row = within(await screen.findByTestId('lead-l1'));
    expect(row.getByText('Laura Gómez')).toBeOnTheScreen();
    expect(row.getByText('Nuevo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('lead-l1'));
    expect(mockRouter.push).toHaveBeenCalledWith('/leads/l1');
  });

  it('searches by name or phone after a pause, and clearing the text drops it', async () => {
    await renderIn(<LeadsList />);
    await screen.findByTestId('lead-l1');

    await fireEvent.changeText(screen.getByTestId('leads-search'), '  laura ');
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'laura', page: 1 })));

    await fireEvent.press(screen.getByLabelText('Borrar búsqueda'));
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20 }));
  });

  it('filters by stage and traffic light, counts them and clears them', async () => {
    await renderIn(<LeadsList />);
    await screen.findByTestId('lead-l1');

    await fireEvent.press(screen.getByTestId('leads-filters'));
    await fireEvent.press(await screen.findByTestId('filter-stage-pagado'));
    await fireEvent.press(await screen.findByTestId('filter-light-verde'));
    await waitFor(() =>
      expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ estado: 'pagado', semaforo: 'verde' })),
    );
    expect(screen.getByLabelText('Filtros, 2 aplicados')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Quitar todos los filtros'));
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20 }));
  });

  it('says when nothing matches the search', async () => {
    useLeadFiltersStore.setState({ list: { q: 'zzz' } });
    api.list.mockResolvedValue(page([]));
    await renderIn(<LeadsList />);
    expect(await screen.findByText('Ningún lead coincide')).toBeOnTheScreen();
  });
});

describe('New lead', () => {
  it('picks a conversation, prefills the form and creates the lead', async () => {
    inbox.listConversations.mockResolvedValue(
      page([conversation({ id: 'c1', leadId: 'l1' }), conversation({ id: 'c2', nombre: 'Pedro Ruiz', telefono: '+57 315 999 8877' })]),
    );
    api.create.mockResolvedValue(lead({ id: 'l9', nombre: 'Pedro Ruiz' }));
    await renderIn(<NewLeadScreen />);

    expect(await screen.findByText('Ya es lead')).toBeOnTheScreen();
    expect(screen.getByTestId('pick-c1')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('pick-c2'));
    expect(screen.getByTestId('lead-form-name').props.value).toBe('Pedro Ruiz');
    await fireEvent.changeText(screen.getByTestId('lead-form-email'), 'pedro@correo.co');
    await fireEvent.press(screen.getByTestId('lead-form-save'));

    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({
        clienteId: 'c2',
        nombre: 'Pedro Ruiz',
        telefono: '573159998877',
        correo: 'pedro@correo.co',
      }),
    );
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/leads/l9'));
    // D17: the confirmation survives the change of screen.
    expect(useToast.getState().toast).toMatchObject({ title: 'Lead creado', description: 'Pedro Ruiz entró al embudo.' });
  });

  it('checks the form before sending', async () => {
    inbox.listConversations.mockResolvedValue(page([conversation({ id: 'c2', nombre: null })]));
    await renderIn(<NewLeadScreen />);
    await fireEvent.press(await screen.findByTestId('pick-c2'));
    await fireEvent.press(screen.getByTestId('lead-form-save'));
    expect(await screen.findByText('Escribe el nombre del lead.')).toBeOnTheScreen();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('searches conversations by text', async () => {
    inbox.listConversations.mockResolvedValue(page([conversation()]));
    await renderIn(<NewLeadScreen />);
    await screen.findByTestId('pick-c1');
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'laura');
    await waitFor(() =>
      expect(inbox.listConversations).toHaveBeenLastCalledWith({ filtro: 'todos', q: 'laura' }, 1),
    );
  });
});

describe('Lead detail', () => {
  it('shows tags, campaigns, the traffic light history and opens the conversation', async () => {
    api.trafficLightHistory.mockResolvedValue(
      page([{ id: 'h1', de: null, a: 'verde', actor: { id: 'u1', nombre: 'Ana Pérez' }, at: '2026-12-10T15:30:00.000Z' }]),
    );
    await renderIn(<LeadDetail id="l1" />);
    expect(await screen.findByText('Promo')).toBeOnTheScreen();
    expect(screen.getByText('Promo diciembre')).toBeOnTheScreen();
    expect(await screen.findByText(/Ana Pérez cambió el semáforo|Caliente/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('open-conversation'));
    expect(mockRouter.push).toHaveBeenCalledWith('/conversations/c1');
  });

  it('changes the stage and the traffic light', async () => {
    api.moveStage.mockResolvedValue(lead({ estado: 'pagado' }));
    api.setTrafficLight.mockResolvedValue(lead({ estado: 'pagado', semaforo: LIGHTS[0]! }));
    await renderIn(<LeadDetail id="l1" />);

    await fireEvent.press(await screen.findByTestId('lead-stage'));
    await fireEvent.press(await screen.findByTestId('stage-option-pagado'));
    await waitFor(() => expect(api.moveStage).toHaveBeenCalledWith('l1', 'pagado'));

    await fireEvent.press(screen.getByTestId('lead-light'));
    await fireEvent.press(await screen.findByTestId('light-option-verde'));
    await waitFor(() => expect(api.setTrafficLight).toHaveBeenCalledWith('l1', 'verde'));
  });

  it('deletes only with a reason and a confirmation', async () => {
    api.remove.mockResolvedValue(undefined);
    await renderIn(<LeadDetail id="l1" />);

    await fireEvent.press(await screen.findByTestId('delete-lead'));
    expect(screen.getByTestId('delete-continue')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('delete-reason-spam'));
    await fireEvent.press(screen.getByTestId('delete-continue'));
    await fireEvent.press(await screen.findByTestId('delete-confirm'));

    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('l1', 'spam'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  });

  it('a lead of another company (404) reads as gone', async () => {
    api.get.mockRejectedValue(createApiError(404, { message: 'Lead no encontrado.' }));
    await renderIn(<LeadDetail id="lx" />);
    expect(await screen.findByText('Este lead ya no existe')).toBeOnTheScreen();
  });
});

describe('Pipeline', () => {
  it('shows one stage per page with its real total', async () => {
    await renderIn(<PipelineBoard />);
    expect(await screen.findByTestId('stage-total-nuevo')).toHaveTextContent('2');
    expect(screen.getByText('Pedro Ruiz')).toBeOnTheScreen();
  });

  it('«Mover a…» moves the card at once and the totals follow', async () => {
    let resolve: (value: ReturnType<typeof lead>) => void = () => undefined;
    api.moveStage.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderIn(<PipelineBoard />);

    await fireEvent.press(await screen.findByTestId('move-l1'));
    await fireEvent.press(await screen.findByTestId('move-option-pagado'));

    await waitFor(() => expect(screen.getByTestId('stage-total-nuevo')).toHaveTextContent('1'));
    expect(screen.getByTestId('stage-total-pagado')).toHaveTextContent('1');
    expect(api.moveStage).toHaveBeenCalledWith('l1', 'pagado');
    await act(async () => {
      resolve(lead({ estado: 'pagado' }));
    });
  });

  it('puts the card back and explains when the API refuses the move', async () => {
    api.moveStage.mockRejectedValue(createApiError(400, { message: 'Esa etapa no existe o está archivada.' }));
    api.pipeline.mockResolvedValueOnce(board()).mockReturnValue(new Promise(() => undefined));
    await renderIn(<PipelineBoard />);

    await fireEvent.press(await screen.findByTestId('move-l1'));
    await fireEvent.press(await screen.findByTestId('move-option-pagado'));

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('No se pudo mover el lead', 'Esa etapa no existe o está archivada.'),
    );
    expect(screen.getByTestId('stage-total-nuevo')).toHaveTextContent('2');
  });
});

describe('Offline', () => {
  it('keeps the data readable and disables every change with a notice', async () => {
    await renderIn(<LeadsTab />);
    // Both views loaded once while online: offline they show what was last loaded.
    await fireEvent.press(screen.getByTestId('leads-view-board'));
    await screen.findByTestId('move-l1');
    await fireEvent.press(screen.getByTestId('leads-view-list'));
    await screen.findByTestId('lead-l1');
    await setOnline(false);

    await waitFor(() => expect(screen.getByTestId('new-lead')).toBeDisabled());
    expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-l1')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('leads-view-board'));
    expect(await screen.findByTestId('move-l1')).toBeDisabled();
    expect(screen.getByText('Sin conexión: podrás hacer cambios cuando vuelva la red.')).toBeOnTheScreen();
  });

  it('the detail cannot be edited offline', async () => {
    await setOnline(false);
    await renderIn(<LeadDetail id="l1" />);
    // Offline, queries pause: the detail comes from a cache filled while online.
    await setOnline(true);
    await screen.findByTestId('lead-stage');
    await setOnline(false);
    await waitFor(() => expect(screen.getByTestId('lead-stage')).toBeDisabled());
    expect(screen.getByTestId('delete-lead')).toBeDisabled();
  });
});
