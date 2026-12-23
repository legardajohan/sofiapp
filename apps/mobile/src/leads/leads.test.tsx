import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { useToast } from '@/components/toast';
import { conversation, page } from '@/inbox/__fakes__/inbox-fixtures';
import { stage } from '@/catalog/__fakes__/catalog-fixtures';
import { catalogApi, conversationActionsApi, inboxApi, leadsApi, organizerApi } from '@/lib/api';
import { pendingItem } from '@/organizer/__fakes__/organizer-fixtures';
import { useSessionStore } from '@/session/session.store';
import { PipelineBoard } from '@/pipeline/pipeline-screen';
import { TestProviders, testQueryClient } from '@/test-utils';
import { LIGHTS, STAGES, board, lead, listItem } from './__fakes__/lead-fixtures';
import { useLeadFiltersStore } from './hooks';
import { LeadDetail } from './lead-detail';
import { LeadsList } from './leads-list';
import { LeadsTab } from './leads-tab';
import { useLeadsView } from './leads-view.store';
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
  organizerApi: { counts: jest.fn(), list: jest.fn(), getPreference: jest.fn() },
  catalogApi: { stages: { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() } },
}));

const api = jest.mocked(leadsApi);
const actions = jest.mocked(conversationActionsApi);
const inbox = jest.mocked(inboxApi);
const organizer = jest.mocked(organizerApi);
const catalog = jest.mocked(catalogApi);

/** The board sizes its pages from the measured viewport; tests have no layout pass, so give it one. */
async function layoutBoard(): Promise<void> {
  await fireEvent(await screen.findByTestId('pipeline-viewport'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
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
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  onlineManager.setOnline(true);
  useLeadsView.setState({ view: 'list' });
  useSessionStore.setState({ status: 'signed-in', user: null });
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
    await layoutBoard();
    expect(await screen.findByTestId('stage-total-nuevo')).toHaveTextContent('2');
    expect(screen.getByText('Pedro Ruiz')).toBeOnTheScreen();
  });

  it('«Mover a…» moves the card at once and the totals follow', async () => {
    let resolve: (value: ReturnType<typeof lead>) => void = () => undefined;
    api.moveStage.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderIn(<PipelineBoard />);
    await layoutBoard();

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
    await layoutBoard();

    await fireEvent.press(await screen.findByTestId('move-l1'));
    await fireEvent.press(await screen.findByTestId('move-option-pagado'));

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('No se pudo mover el lead', 'Esa etapa no existe o está archivada.'),
    );
    expect(screen.getByTestId('stage-total-nuevo')).toHaveTextContent('2');
  });

  it('deletes a lead from its card after a reason and a confirmation', async () => {
    api.remove.mockResolvedValue(undefined);
    await renderIn(<PipelineBoard />);
    await layoutBoard();

    await fireEvent.press(await screen.findByTestId('delete-l1'));
    expect(screen.getByTestId('delete-continue')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('delete-reason-spam'));
    await fireEvent.press(screen.getByTestId('delete-continue'));
    await fireEvent.press(await screen.findByTestId('delete-confirm'));

    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('l1', 'spam'));
    expect(useToast.getState().toast).toMatchObject({ title: 'Lead eliminado', description: 'Laura Gómez salió del embudo.' });
  });

  it('explains when the API refuses to delete the lead', async () => {
    api.remove.mockRejectedValue(createApiError(404, { message: 'Lead no encontrado.' }));
    await renderIn(<PipelineBoard />);
    await layoutBoard();

    await fireEvent.press(await screen.findByTestId('delete-l1'));
    await fireEvent.press(screen.getByTestId('delete-reason-spam'));
    await fireEvent.press(screen.getByTestId('delete-continue'));
    await fireEvent.press(await screen.findByTestId('delete-confirm'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('No se pudo eliminar el lead', 'Lead no encontrado.'));
  });
});

describe('The header + follows the view', () => {
  function signInAs(rolEmpresa: 'administrador' | undefined): void {
    useSessionStore.setState({
      status: 'signed-in',
      user: {
        sub: 'u1',
        nombre: 'Ana',
        email: 'ana@empresa.co',
        rol: 'admin',
        ...(rolEmpresa ? { rolEmpresa } : {}),
        tenantId: 't1',
        esPrincipal: false,
        puedeGestionarAdministradores: false,
      },
    });
  }

  it('creates a lead on the list and a stage on the board', async () => {
    signInAs('administrador');
    managedStages();
    catalog.stages.create.mockResolvedValue(stage({ id: 'e9', key: 'demo', label: 'Demo', orden: 8 }));
    await renderIn(<LeadsTab />);
    expect(screen.getByTestId('new-lead')).toBeOnTheScreen();
    expect(screen.queryByTestId('new-stage')).toBeNull();

    await fireEvent.press(screen.getByTestId('leads-view-board'));
    await layoutBoard();
    expect(screen.queryByTestId('new-lead')).toBeNull();
    await fireEvent.press(screen.getByTestId('new-stage'));
    expect(screen.getByTestId('stage-form-save')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('stage-form-name'), 'Demo');
    await fireEvent.press(screen.getByTestId('stage-form-save'));

    await waitFor(() => expect(catalog.stages.create).toHaveBeenCalledWith({ label: 'Demo', color: expect.any(String) }));
    await waitFor(() =>
      expect(useToast.getState().toast).toMatchObject({ title: 'Etapa creada', description: '«Demo» quedó al final del embudo.' }),
    );
    // The board asks for its columns again, so the new stage gets its banner.
    await waitFor(() => expect(api.pipeline.mock.calls.length).toBeGreaterThan(1));
  });

  /** The board's two columns, as Más › Etapas sees them (with their leads), plus one more stage. */
  function managedStages(): void {
    catalog.stages.list.mockResolvedValue([
      stage({ id: 'e1', key: 'nuevo', label: 'Nuevo', orden: 0, esDefecto: true, leads: 2 }),
      stage({ id: 'e2', key: 'pagado', label: 'Pagado', orden: 1, esDefecto: false, leads: 3 }),
      stage({ id: 'e3', key: 'perdido', label: 'Perdido', orden: 2, esDefecto: false, leads: 0 }),
    ]);
  }

  it('edits the stage in front from the board', async () => {
    signInAs('administrador');
    managedStages();
    catalog.stages.update.mockResolvedValue(stage({ id: 'e2', key: 'pagado', label: 'Cobrado' }));
    useLeadsView.setState({ view: 'board' });
    await renderIn(<LeadsTab />);
    await layoutBoard();

    await fireEvent.press(await screen.findByTestId('stage-banner-pagado'));
    expect(screen.getByTestId('pipeline-position')).toHaveTextContent('Etapa 2 de 2');
    await waitFor(() => expect(catalog.stages.list).toHaveBeenCalled());
    await fireEvent.press(screen.getByTestId('stage-options'));
    await fireEvent.press(await screen.findByLabelText('Editar'));
    await fireEvent.changeText(screen.getByTestId('stage-form-name'), 'Cobrado');
    await fireEvent.press(screen.getByTestId('stage-form-save'));

    await waitFor(() => expect(catalog.stages.update).toHaveBeenCalledWith('e2', { label: 'Cobrado' }));
    await waitFor(() => expect(useToast.getState().toast).toMatchObject({ title: 'Etapa guardada' }));
  });

  it('deletes a stage with leads from a long press on its banner, asking where they go', async () => {
    signInAs('administrador');
    managedStages();
    catalog.stages.remove.mockResolvedValue(undefined);
    useLeadsView.setState({ view: 'board' });
    await renderIn(<LeadsTab />);
    await layoutBoard();
    await waitFor(() => expect(catalog.stages.list).toHaveBeenCalled());

    await fireEvent(await screen.findByTestId('stage-banner-pagado'), 'longPress');
    await fireEvent.press(await screen.findByLabelText('Eliminar'));
    await screen.findByLabelText('Mover los 3 leads a…');
    await fireEvent.press(screen.getByTestId('move-to-e3'));
    await fireEvent.press(screen.getByTestId('stage-move-and-delete'));

    await waitFor(() => expect(catalog.stages.remove).toHaveBeenCalledWith('e2', { moveTo: 'e3' }));
    await waitFor(() => expect(useToast.getState().toast).toMatchObject({ title: 'Leads movidos y etapa eliminada' }));
  });

  it('hides the board + from whoever may not configure the funnel', async () => {
    signInAs(undefined);
    useLeadsView.setState({ view: 'board' });
    await renderIn(<LeadsTab />);
    await layoutBoard();
    expect(screen.queryByTestId('new-stage')).toBeNull();
    expect(screen.queryByTestId('stage-options')).toBeNull();
  });
});

describe('Offline', () => {
  it('keeps the data readable and disables every change with a notice', async () => {
    await renderIn(<LeadsTab />);
    // Both views loaded once while online: offline they show what was last loaded.
    await fireEvent.press(screen.getByTestId('leads-view-board'));
    await layoutBoard();
    await screen.findByTestId('move-l1');
    await fireEvent.press(screen.getByTestId('leads-view-list'));
    await screen.findByTestId('lead-l1');
    await setOnline(false);

    await waitFor(() => expect(screen.getByTestId('new-lead')).toBeDisabled());
    expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-l1')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('leads-view-board'));
    await layoutBoard();
    expect(await screen.findByTestId('move-l1')).toBeDisabled();
    expect(screen.getByTestId('delete-l1')).toBeDisabled();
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

describe('Pipeline banners and reminders', () => {
  function signIn(): void {
    useSessionStore.setState({
      status: 'signed-in',
      user: {
        sub: 'u1',
        nombre: 'Ana',
        email: 'ana@empresa.co',
        rol: 'admin',
        rolEmpresa: 'asesor',
        tenantId: 't1',
        esPrincipal: false,
        puedeGestionarAdministradores: false,
      },
    });
  }

  it('shows every stage as a banner with its total, and a tap jumps to it', async () => {
    await renderIn(<PipelineBoard />);
    await layoutBoard();

    expect(screen.getByTestId('stage-banner-nuevo')).toBeSelected();
    expect(screen.getByTestId('stage-total-nuevo')).toHaveTextContent('2');
    expect(screen.getByTestId('stage-total-pagado')).toHaveTextContent('0');

    await fireEvent.press(screen.getByTestId('stage-banner-pagado'));
    expect(screen.getByTestId('stage-banner-pagado')).toBeSelected();
    expect(screen.getByTestId('stage-banner-nuevo')).not.toBeSelected();
  });

  it('hides the reminders button from whoever cannot read notes', async () => {
    await renderIn(<PipelineBoard />);
    await layoutBoard();
    await screen.findByTestId('move-l1');
    expect(screen.queryByTestId('pendings-l1')).toBeNull();
    expect(organizer.counts).not.toHaveBeenCalled();
  });

  it('opens on the gold «Pendientes» page: the reminders in time order, each one opening its detail', async () => {
    signIn();
    organizer.counts.mockResolvedValue({ pendiente: 2, vencido: 1, pospuesto: 0, cerrado: 0 });
    organizer.list.mockImplementation(async (state) => ({
      data:
        state === 'vencido'
          ? [pendingItem({ id: 'v1', estado: 'vencido', programadoDia: '2026-12-01', programadoHora: '08:00', descripcion: 'Enviar la cotización' })]
          : state === 'pendiente'
            ? [
                pendingItem({ id: 'p2', programadoDia: '2026-12-20', programadoHora: '15:00', descripcion: 'Segunda llamada' }),
                pendingItem({ id: 'p1', programadoDia: '2026-12-20', programadoHora: '09:30', descripcion: 'Primera llamada' }),
              ]
            : [],
      page: 1,
      limit: 20,
      total: state === 'pendiente' ? 2 : state === 'vencido' ? 1 : 0,
    }));
    await renderIn(<PipelineBoard />);
    await layoutBoard();

    expect(screen.getByTestId('stage-banner-agenda')).toBeSelected();
    expect(screen.getByTestId('pipeline-position')).toHaveTextContent('Recordatorios de tus leads, por fecha');
    await waitFor(() => expect(screen.getByTestId('stage-total-agenda')).toHaveTextContent('3'));
    expect(organizer.counts).toHaveBeenCalledWith({});

    const list = await screen.findByTestId('agenda-list');
    const rows = within(list).getAllByRole('button').map((row) => row.props.testID as string);
    expect(rows).toEqual(['agenda-v1', 'agenda-p1', 'agenda-p2']);
    expect(within(list).getByText('Vencidos')).toBeOnTheScreen();
    expect(within(list).getByText('09:30')).toBeOnTheScreen();
    expect(within(list).getByText('Primera llamada')).toBeOnTheScreen();

    await fireEvent.press(within(list).getByTestId('agenda-p1'));
    expect(mockRouter.push).toHaveBeenCalledWith('/organizer/p1');

    // The stages follow: «Nuevo» is the second banner.
    await fireEvent.press(screen.getByTestId('stage-banner-nuevo'));
    expect(screen.getByTestId('pipeline-position')).toHaveTextContent('Etapa 1 de 2');
  });

  it('without access to the reminders the board opens on the first stage', async () => {
    await renderIn(<PipelineBoard />);
    await layoutBoard();
    expect(screen.queryByTestId('stage-banner-agenda')).toBeNull();
    expect(screen.getByTestId('stage-banner-nuevo')).toBeSelected();
  });

  it("counts the lead's open reminders and lists them; each opens its detail", async () => {
    signIn();
    organizer.counts.mockResolvedValue({ pendiente: 1, vencido: 1, pospuesto: 0, cerrado: 4 });
    organizer.list.mockImplementation(async (state) => ({
      data:
        state === 'vencido'
          ? [pendingItem({ id: 'n1', estado: 'vencido', descripcion: 'Enviar la cotización' })]
          : state === 'pendiente'
            ? [pendingItem({ id: 'n2', descripcion: 'Llamar para confirmar la matrícula' })]
            : [],
      page: 1,
      limit: 20,
      total: state === 'pospuesto' ? 0 : 1,
    }));
    await renderIn(<PipelineBoard />);
    await layoutBoard();

    expect(await screen.findByTestId('pendings-count-l1')).toHaveTextContent('2');
    expect(organizer.counts).toHaveBeenCalledWith({ clienteId: 'c1' });

    await fireEvent.press(screen.getByTestId('pendings-l1'));
    expect(await screen.findByText('Pendientes de Laura Gómez')).toBeOnTheScreen();
    // The agenda page lists them too: look inside the sheet.
    const sheet = await screen.findByTestId('lead-pendings-list');
    expect(within(sheet).getByText('Enviar la cotización')).toBeOnTheScreen();
    expect(within(sheet).getByText('Llamar para confirmar la matrícula')).toBeOnTheScreen();
    expect(organizer.list).toHaveBeenCalledWith('vencido', { clienteId: 'c1' }, 1);

    await fireEvent.press(screen.getByTestId('pending-n1'));
    expect(mockRouter.push).toHaveBeenCalledWith('/organizer/n1');
  });

  it('with no reminders, points to the notes of the lead', async () => {
    signIn();
    organizer.counts.mockResolvedValue({ pendiente: 0, vencido: 0, pospuesto: 0, cerrado: 0 });
    organizer.list.mockResolvedValue({ data: [], page: 1, limit: 20, total: 0 });
    await renderIn(<PipelineBoard />);
    await layoutBoard();

    await fireEvent.press(await screen.findByTestId('pendings-l1'));
    expect(screen.queryByTestId('pendings-count-l1')).toBeNull();
    expect(await screen.findByText('Sin pendientes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Abrir el lead'));
    expect(mockRouter.push).toHaveBeenCalledWith('/leads/l1');
  });
});
