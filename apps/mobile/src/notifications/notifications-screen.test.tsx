import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { CompanyRole } from '@sofiapp/shared/auth';
import { notificationsApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { notification, notificationsPage } from './__fakes__/notification-fixtures';
import { NotificationsScreen } from './notifications-screen';

// MOB-10 criteria 5–7: four states, more pages, tap marks and navigates, mark all.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  // The header is the stack's; render its right action so it can be pressed here.
  Stack: { Screen: ({ options }: { options?: { headerRight?: () => ReactNode } }) => options?.headerRight?.() ?? null },
}));
jest.mock('@/lib/api', () => ({
  notificationsApi: { list: jest.fn(), unreadCount: jest.fn(), markRead: jest.fn(), markAllRead: jest.fn() },
}));

const api = jest.mocked(notificationsApi);

function signIn(rolEmpresa: CompanyRole): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      email: 'ana@empresa.co',
      rol: 'admin',
      rolEmpresa,
      tenantId: 't1',
      esPrincipal: false,
      puedeGestionarAdministradores: false,
    },
  });
}

async function renderScreen(): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      <NotificationsScreen />
    </TestProviders>,
  );
}

describe('NotificationsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    signIn('asesor');
    api.unreadCount.mockResolvedValue(1);
    api.markRead.mockResolvedValue(notification({ leidaAt: new Date().toISOString() }));
    api.markAllRead.mockResolvedValue(undefined);
  });

  it('shows the skeleton while the first page loads', async () => {
    api.list.mockReturnValue(new Promise(() => undefined));
    await renderScreen();
    expect(screen.getByLabelText('Cargando notificaciones')).toBeOnTheScreen();
  });

  it('shows the error with «Reintentar», which loads again', async () => {
    api.list.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(notificationsPage([notification()]));
    await renderScreen();
    await fireEvent.press(await screen.findByText('Reintentar'));
    expect(await screen.findByText('Carlos te asignó una conversación')).toBeOnTheScreen();
  });

  it('shows the empty state', async () => {
    api.list.mockResolvedValue(notificationsPage([]));
    api.unreadCount.mockResolvedValue(0);
    await renderScreen();
    expect(await screen.findByText('No tienes notificaciones')).toBeOnTheScreen();
  });

  it('marks a notification read and opens its conversation', async () => {
    api.list.mockResolvedValue(notificationsPage([notification()]));
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('notification-n1'));
    expect(api.markRead).toHaveBeenCalledWith('n1');
    expect(mockPush).toHaveBeenCalledWith('/conversations/64b7f0c2a1b2c3d4e5f60718');
  });

  it('a deletion request only marks it read for an asesor; an administrator opens Usuarios', async () => {
    const request = notification({ id: 'n2', tipo: 'account_deletion_request', conversacionId: null, mensaje: 'Solicitud de eliminación' });
    api.list.mockResolvedValue(notificationsPage([request]));
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('notification-n2'));
    expect(api.markRead).toHaveBeenCalledWith('n2');
    expect(mockPush).not.toHaveBeenCalled();

    await act(async () => signIn('administrador'));
    await fireEvent.press(screen.getByTestId('notification-n2'));
    expect(mockPush).toHaveBeenCalledWith('/users');
  });

  it('does not mark again a notification already read', async () => {
    api.list.mockResolvedValue(notificationsPage([notification({ leidaAt: new Date().toISOString() })]));
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('notification-n1'));
    expect(api.markRead).not.toHaveBeenCalled();
  });

  it('marks all as read, and the action is disabled without unread', async () => {
    api.list.mockResolvedValue(notificationsPage([notification()]));
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('mark-all-read')).not.toBeDisabled());
    // After marking, the count the API answers is 0.
    api.unreadCount.mockResolvedValue(0);
    await fireEvent.press(screen.getByTestId('mark-all-read'));
    await waitFor(() => expect(api.markAllRead).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('mark-all-read')).toBeDisabled());
  });

  it('loads the next page at the end of the list', async () => {
    api.list
      .mockResolvedValueOnce(notificationsPage([notification()], 1, 2, 1))
      .mockResolvedValueOnce(notificationsPage([notification({ id: 'n3', mensaje: 'Sofi te traspasó una conversación', tipo: 'handoff' })], 2, 2, 1));
    await renderScreen();
    await screen.findByText('Carlos te asignó una conversación');
    await act(async () => {
      await fireEvent(screen.getByTestId('notifications-list'), 'endReached');
    });
    expect(await screen.findByText('Sofi te traspasó una conversación')).toBeOnTheScreen();
    expect(api.list).toHaveBeenLastCalledWith(2, 20);
  });
});
