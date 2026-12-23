import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ISessionUser } from '@sofiapp/shared/auth';
import type { ConversationDTO, Paginated } from '@sofiapp/shared/inbox';
import { inboxApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { conversation, page } from './__fakes__/inbox-fixtures';
import { useInboxFiltersStore } from './inbox-filters.store';
import { InboxScreen } from './inbox-screen';

// MOB-06 criteria 1 and 8: list, filters, empty / loading / error states.

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  Link: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/lib/api', () => ({
  inboxApi: {
    listConversations: jest.fn(),
    listMessages: jest.fn(),
    markConversationRead: jest.fn(),
    listTags: jest.fn(),
    listTenantUsers: jest.fn(),
  },
}));

const api = jest.mocked(inboxApi);

function signIn(rolEmpresa: ISessionUser['rolEmpresa']): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana Pérez',
      email: 'ana@empresa.co',
      rol: 'admin',
      rolEmpresa,
      tenantId: 't1',
      esPrincipal: false,
      puedeGestionarAdministradores: false,
    },
  });
}

function renderScreen(): Promise<unknown> {
  return render(
    <TestProviders client={testQueryClient()}>
      <InboxScreen />
    </TestProviders>,
  );
}

describe('InboxScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useInboxFiltersStore.setState({ userId: null, filters: null });
    api.listTags.mockResolvedValue([{ id: 'tag1', nombre: 'VIP', color: '#7c3aed', semaforo: null }]);
    api.listTenantUsers.mockResolvedValue([]);
  });

  it('shows the skeleton, then the rows; an advisor starts on «Mías»', async () => {
    signIn('asesor');
    // Held until the skeleton was seen: an immediate value can land inside the async render.
    let respond: (value: Paginated<ConversationDTO>) => void = () => undefined;
    api.listConversations.mockReturnValue(new Promise((resolve) => (respond = resolve)));
    await renderScreen();
    expect(screen.getByLabelText('Cargando conversaciones')).toBeTruthy();

    respond(page([conversation()]));
    expect(await screen.findByText('Laura Gómez')).toBeTruthy();
    expect(screen.getByText('¿A qué hora abren?')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(api.listConversations).toHaveBeenCalledWith({ filtro: 'mios' }, 1);
  });

  it('administrators start on «Todas»; tapping a row opens the conversation', async () => {
    signIn('administrador');
    api.listConversations.mockResolvedValue(page([conversation()]));
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText(/^Laura Gómez\. 2 mensajes sin leer/));
    expect(api.listConversations).toHaveBeenCalledWith({ filtro: 'todos' }, 1);
    expect(mockPush).toHaveBeenCalledWith('/conversations/c1');
  });

  it('choosing a status applies at once; the chip shows it and the clear line resets it (MOB-20 D3)', async () => {
    signIn('administrador');
    api.listConversations.mockImplementation(async (filters) =>
      filters.estado ? page([]) : page([conversation()]),
    );
    await renderScreen();
    await screen.findByText('Laura Gómez');
    // No filter on: no result line.
    expect(screen.queryByTestId('inbox-filters-clear')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Estado: todos'));
    await fireEvent.press(screen.getByLabelText('Pago pendiente'));

    expect(await screen.findByText('Nada con estos filtros')).toBeTruthy();
    expect(api.listConversations).toHaveBeenLastCalledWith({ filtro: 'todos', estado: 'pago_pendiente' }, 1);
    expect(screen.getByText('Estado: Pago pendiente')).toBeTruthy();
    expect(await screen.findByText('0 conversaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('inbox-filters-clear'));
    expect(await screen.findByText('Laura Gómez')).toBeTruthy();
    expect(screen.getByText('Estado')).toBeTruthy();
  });

  it('the tag chip names the chosen tag', async () => {
    signIn('administrador');
    api.listConversations.mockResolvedValue(page([conversation()]));
    await renderScreen();
    await screen.findByText('Laura Gómez');

    await fireEvent.press(screen.getByLabelText('Etiqueta: todas'));
    await fireEvent.press(await screen.findByLabelText('VIP'));

    expect(api.listConversations).toHaveBeenLastCalledWith({ filtro: 'todos', etiqueta: 'tag1' }, 1);
    expect(await screen.findByText('Etiqueta: VIP')).toBeTruthy();
    expect(await screen.findByText('1 conversación')).toBeTruthy();
  });

  it('«Sofi activa» lists only conversations with Sofi on (MOB-11 criterion 4)', async () => {
    signIn('administrador');
    api.listConversations.mockImplementation(async (filters) =>
      filters.filtro === 'sofi' ? page([conversation({ id: 'c2', nombre: 'Pedro Ruiz' })]) : page([conversation()]),
    );
    await renderScreen();
    await screen.findByText('Laura Gómez');

    await fireEvent.press(screen.getByLabelText('Vista: Todas'));
    await fireEvent.press(screen.getByLabelText('Sofi activa'));

    expect(await screen.findByText('Pedro Ruiz')).toBeTruthy();
    expect(api.listConversations).toHaveBeenLastCalledWith({ filtro: 'sofi' }, 1);
  });

  it('tapping the view already chosen closes the picker', async () => {
    signIn('administrador');
    api.listConversations.mockResolvedValue(page([conversation()]));
    await renderScreen();
    await screen.findByText('Laura Gómez');

    await fireEvent.press(screen.getByLabelText('Vista: Todas'));
    expect(screen.getByTestId('inbox-filter-option-sofi')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('inbox-filter-option-todos'));
    expect(screen.queryByTestId('inbox-filter-option-sofi')).toBeNull();
    expect(api.listConversations).toHaveBeenLastCalledWith({ filtro: 'todos' }, 1);
  });

  it('a failure says so and offers «Reintentar»', async () => {
    signIn('asesor');
    api.listConversations.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(page([conversation()]));
    await renderScreen();
    expect(await screen.findByText('No se pudieron cargar las conversaciones')).toBeTruthy();
    await fireEvent.press(screen.getByText('Reintentar'));
    expect(await screen.findByText('Laura Gómez')).toBeTruthy();
  });

  it('an empty inbox without filters explains where conversations come from', async () => {
    signIn('administrador');
    api.listConversations.mockResolvedValue(page([]));
    await renderScreen();
    expect(await screen.findByText('Aún no hay conversaciones')).toBeTruthy();
  });
});
