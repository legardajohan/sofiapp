import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { inboxApi, organizerApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { CLOSE_REASONS, pendingEvent, pendingItem } from './__fakes__/organizer-fixtures';
import { useOrganizerFilters } from './filters.store';
import { ManagePendingSheets } from './manage-pending-sheets';
import { useManagePending } from './manage.store';
import { OrganizerScreen } from './organizer-screen';
import { PendingDetail } from './pending-detail';
import { ReminderDock } from './reminder-dock';

// MOB-13 criteria 1–4 and 8: the list with its states, counts and filters; close, postpone and
// reopen; the in-app reminder; and the screen for a role without access.

const mockRouter = { push: jest.fn(), navigate: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/api', () => ({
  organizerApi: {
    getPreference: jest.fn(),
    setPreference: jest.fn(),
    list: jest.fn(),
    counts: jest.fn(),
    active: jest.fn(),
    get: jest.fn(),
    history: jest.fn(),
    activity: jest.fn(),
    close: jest.fn(),
    postpone: jest.fn(),
    reopen: jest.fn(),
    listCloseReasons: jest.fn(),
    createCloseReason: jest.fn(),
  },
  inboxApi: { listTags: jest.fn(), listTenantUsers: jest.fn() },
  conversationActionsApi: {},
  sendWindowApi: {},
}));

const api = jest.mocked(organizerApi);
const inbox = jest.mocked(inboxApi);
const ITEM = pendingItem();

function signIn(withRole = true): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      email: 'ana@empresa.co',
      rol: 'admin',
      ...(withRole ? { rolEmpresa: 'asesor' as const } : {}),
      tenantId: 't1',
      esPrincipal: false,
      puedeGestionarAdministradores: false,
    },
  });
}

async function renderWithSheets(children: React.ReactElement): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      {children}
      <ManagePendingSheets />
      <PortalHost />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  signIn();
  useOrganizerFilters.setState({ view: 'pendiente', filters: {}, clientName: null });
  useManagePending.setState({ action: null, pending: null });
  api.getPreference.mockResolvedValue({ activo: true });
  api.setPreference.mockImplementation(async (activo) => ({ activo }));
  api.list.mockResolvedValue({ data: [ITEM], page: 1, limit: 20, total: 1 });
  api.counts.mockResolvedValue({ pendiente: 1, vencido: 3, pospuesto: 0, cerrado: 7 });
  api.active.mockResolvedValue({ items: [], total: 0 });
  api.get.mockResolvedValue(ITEM);
  api.history.mockResolvedValue([pendingEvent()]);
  api.activity.mockResolvedValue({ data: [pendingEvent({ tipo: 'pospuesto', motivo: 'Pidió el lunes' })], page: 1, limit: 20, total: 1 });
  api.close.mockResolvedValue(pendingItem({ estado: 'cerrado' }));
  api.postpone.mockResolvedValue(pendingItem({ estado: 'pospuesto' }));
  api.reopen.mockResolvedValue(undefined);
  api.listCloseReasons.mockResolvedValue(CLOSE_REASONS);
  api.createCloseReason.mockResolvedValue({ id: 'r2', nombre: 'Pidió cotización' });
  inbox.listTags.mockResolvedValue([]);
  inbox.listTenantUsers.mockResolvedValue([
    { id: 'u1', nombre: 'Ana', rolEmpresa: 'asesor', activo: true },
    { id: 'u2', nombre: 'Bruno', rolEmpresa: 'coordinador', activo: true },
  ] as never);
});

describe('Organizer list', () => {
  it('lists the upcoming ones with the counts of every state', async () => {
    await renderWithSheets(<OrganizerScreen />);
    expect(await screen.findByText('Llamar para confirmar la matrícula')).toBeTruthy();
    expect(api.list).toHaveBeenCalledWith('pendiente', {}, 1);
    expect(await screen.findByLabelText('Vencidos: 3')).toBeTruthy();
    expect(screen.getByLabelText('Cerrados: 7')).toBeTruthy();
  });

  it('switches state and opens a pending task', async () => {
    await renderWithSheets(<OrganizerScreen />);
    await fireEvent.press(await screen.findByTestId('organizer-view-vencido'));
    await waitFor(() => expect(api.list).toHaveBeenCalledWith('vencido', {}, 1));
    await fireEvent.press(await screen.findByTestId(`pending-${ITEM.id}`));
    expect(mockRouter.push).toHaveBeenCalledWith(`/organizer/${ITEM.id}`);
  });

  it('shows the empty state of the chosen state', async () => {
    api.list.mockResolvedValue({ data: [], page: 1, limit: 20, total: 0 });
    await renderWithSheets(<OrganizerScreen />);
    expect(await screen.findByText('No tienes pendientes próximos')).toBeTruthy();
  });

  it('a failed load offers to retry', async () => {
    api.list.mockRejectedValue(new Error('offline'));
    await renderWithSheets(<OrganizerScreen />);
    const retry = await screen.findByText('Reintentar', {}, { timeout: 5000 });
    api.list.mockResolvedValue({ data: [ITEM], page: 1, limit: 20, total: 1 });
    await fireEvent.press(retry);
    expect(await screen.findByText('Llamar para confirmar la matrícula')).toBeTruthy();
  });

  it('filters by responsible and counts the active filter', async () => {
    await renderWithSheets(<OrganizerScreen />);
    await fireEvent.press(await screen.findByTestId('organizer-filters'));
    await screen.findAllByText('Bruno');
    await fireEvent.press(screen.getAllByLabelText('Bruno')[0]!);
    await waitFor(() => expect(api.list).toHaveBeenCalledWith('pendiente', { responsableId: 'u2' }, 1));
    expect(api.counts).toHaveBeenCalledWith({ responsableId: 'u2' });
    expect(screen.getByLabelText('Filtros, 1 activos')).toBeTruthy();
  });

  it('filters by a day range', async () => {
    await renderWithSheets(<OrganizerScreen />);
    await fireEvent.press(await screen.findByTestId('organizer-filters'));
    await fireEvent.press(screen.getByTestId('filter-from'));
    await fireEvent(screen.getByTestId('filter-from-picker'), 'valueChange', {}, new Date(2026, 11, 15));
    await waitFor(() => expect(api.list).toHaveBeenCalledWith('pendiente', { desde: '2026-12-15' }, 1));
  });

  it('shows the activity feed in «Historial»', async () => {
    await renderWithSheets(<OrganizerScreen />);
    await fireEvent.press(await screen.findByTestId('organizer-view-historial'));
    expect(await screen.findByText(/Pidió el lunes/)).toBeTruthy();
  });

  it('turns reminders off optimistically', async () => {
    await renderWithSheets(<OrganizerScreen />);
    // «On» is also the default while the preference loads, but the switch stays disabled until it
    // arrives: wait for it to be usable, or the press is ignored on a slow runner (CI).
    await waitFor(() => expect(screen.getByTestId('organizer-switch')).toBeEnabled());
    expect(screen.getByTestId('organizer-switch').props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByTestId('organizer-switch'));
    await waitFor(() => expect(api.setPreference).toHaveBeenCalledWith(false));
    expect(await screen.findByText('Apagados: no recibirás avisos.')).toBeTruthy();
  });

  it('explains why there is nothing for a role without access', async () => {
    signIn(false);
    await renderWithSheets(<OrganizerScreen />);
    expect(screen.getByText('El Organizador no está disponible para tu rol')).toBeTruthy();
    expect(api.list).not.toHaveBeenCalled();
    expect(api.counts).not.toHaveBeenCalled();
  });
});

describe('Pending task detail', () => {
  it('shows the task with its history and closes it with reasons', async () => {
    await renderWithSheets(<PendingDetail id={ITEM.id} />);
    expect(await screen.findByText('Laura Gómez')).toBeTruthy();
    expect(await screen.findByText('Ana, ' , { exact: false })).toBeTruthy();

    await fireEvent.press(screen.getByTestId('detail-close'));
    expect(screen.getByTestId('close-submit').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(await screen.findByTestId('reason-contactado'));
    await fireEvent.press(screen.getByTestId('reason-other'));
    await fireEvent.changeText(screen.getByTestId('reason-other-text'), 'Prefiere correo');
    await fireEvent.changeText(screen.getByLabelText('Comentario'), 'Volver a escribir en enero');
    await fireEvent.press(screen.getByTestId('close-submit'));

    await waitFor(() =>
      expect(api.close).toHaveBeenCalledWith(ITEM.id, {
        motivoKeys: ['contactado'],
        motivoIds: [],
        otro: { texto: 'Prefiere correo' },
        comentario: 'Volver a escribir en enero',
        tagIds: [],
        version: ITEM.version,
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('close-submit')).toBeNull());
  });

  it('a 409 tells it was already handled and closes the sheet', async () => {
    api.close.mockRejectedValue(createApiError(409, { message: 'Este pendiente ya fue gestionado.' }));
    await renderWithSheets(<PendingDetail id={ITEM.id} />);
    await fireEvent.press(await screen.findByTestId('detail-close'));
    await fireEvent.press(await screen.findByTestId('reason-contactado'));
    await fireEvent.press(screen.getByTestId('close-submit'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Este pendiente ya fue gestionado.', expect.any(String)));
    await waitFor(() => expect(screen.queryByTestId('close-submit')).toBeNull());
  });

  it('postpones to a new day and time with a reason', async () => {
    await renderWithSheets(<PendingDetail id={ITEM.id} />);
    await fireEvent.press(await screen.findByTestId('detail-postpone'));
    await fireEvent.press(screen.getByTestId('postpone-day'));
    await fireEvent(screen.getByTestId('postpone-day-picker'), 'valueChange', {}, new Date(2099, 0, 5));
    await fireEvent.press(screen.getByTestId('postpone-time'));
    await fireEvent(screen.getByTestId('postpone-time-picker'), 'valueChange', {}, new Date(2099, 0, 5, 16, 15));
    expect(screen.getByTestId('postpone-submit').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId('postpone-reason'), 'Pidió que lo llamemos el lunes');
    await fireEvent.press(screen.getByTestId('postpone-submit'));

    await waitFor(() =>
      expect(api.postpone).toHaveBeenCalledWith(ITEM.id, {
        motivo: 'Pidió que lo llamemos el lunes',
        nuevoDia: '2099-01-05',
        nuevaHora: '16:15',
        tagIds: [],
        version: ITEM.version,
      }),
    );
  });

  it('does not postpone to a moment already past', async () => {
    await renderWithSheets(<PendingDetail id={ITEM.id} />);
    await fireEvent.press(await screen.findByTestId('detail-postpone'));
    await fireEvent.press(screen.getByTestId('postpone-day'));
    await fireEvent(screen.getByTestId('postpone-day-picker'), 'valueChange', {}, new Date(2020, 0, 5));
    await fireEvent.changeText(screen.getByTestId('postpone-reason'), 'Un motivo');
    expect(screen.getByText('Elige una fecha y hora posteriores a la actual.')).toBeTruthy();
    expect(screen.getByTestId('postpone-submit').props.accessibilityState.disabled).toBe(true);
  });

  it('reopens a closed task', async () => {
    api.get.mockResolvedValue(pendingItem({ estado: 'cerrado', cerradoAt: '2026-12-14T16:00:00.000Z', cerradoPor: { id: 'u1', nombre: 'Ana' } }));
    await renderWithSheets(<PendingDetail id={ITEM.id} />);
    expect(screen.queryByTestId('detail-close')).toBeNull();
    await fireEvent.press(await screen.findByTestId('detail-reopen'));
    await waitFor(() => expect(api.reopen).toHaveBeenCalledWith(ITEM.id));
  });

  it('a task from another company or deleted shows it is not available', async () => {
    api.get.mockRejectedValue(createApiError(404, { message: 'Pendiente no encontrado.' }));
    await renderWithSheets(<PendingDetail id={ITEM.id} />);
    expect(await screen.findByText('Este pendiente ya no está disponible')).toBeTruthy();
  });
});

describe('In-app reminder', () => {
  const DUE = pendingItem({ estado: 'vencido' });

  it('shows the first due reminder with close and postpone, and counts the rest', async () => {
    api.active.mockResolvedValue({ items: [DUE, pendingItem({ id: '64b000000000000000000002' })], total: 2 });
    await renderWithSheets(<ReminderDock />);
    expect(await screen.findByTestId('reminder-dock')).toBeTruthy();
    expect(screen.getByText('Llamar para confirmar la matrícula')).toBeTruthy();
    expect(screen.getByText('Ver los 2 en el Organizador')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('reminder-close'));
    expect(await screen.findByTestId('close-submit')).toBeTruthy();
    expect(screen.queryByTestId('reminder-dock')).toBeNull();
  });

  it('minimizes to a pill and comes back', async () => {
    api.active.mockResolvedValue({ items: [DUE], total: 1 });
    await renderWithSheets(<ReminderDock />);
    await fireEvent.press(await screen.findByTestId('reminder-minimize'));
    expect(screen.queryByTestId('reminder-dock')).toBeNull();
    await fireEvent.press(screen.getByTestId('reminder-pill'));
    expect(screen.getByTestId('reminder-dock')).toBeTruthy();
  });

  it('nothing shows with the switch off, and the reminders are not asked', async () => {
    api.getPreference.mockResolvedValue({ activo: false });
    api.active.mockResolvedValue({ items: [DUE], total: 1 });
    await renderWithSheets(<ReminderDock />);
    await waitFor(() => expect(api.getPreference).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('reminder-dock')).toBeNull());
  });

  it('nothing shows nor is asked without access', async () => {
    signIn(false);
    api.active.mockResolvedValue({ items: [DUE], total: 1 });
    await renderWithSheets(<ReminderDock />);
    expect(screen.queryByTestId('reminder-dock')).toBeNull();
    expect(api.active).not.toHaveBeenCalled();
    expect(api.getPreference).not.toHaveBeenCalled();
  });
});
