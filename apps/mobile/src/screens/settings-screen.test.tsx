import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { PortalHost } from '@rn-primitives/portal';
import type { ISessionProfile } from '@sofiapp/shared/auth';
import { accountApi, authApi } from '@/lib/api';
import { signOut } from '@/session/session-actions';
import { useSessionStore } from '@/session/session.store';
import { SettingsScreen } from './settings-screen';
import { useThemePreference } from '@/theme/theme-preference';
import { enablePush } from '@/notifications/push-registration';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

// MOB-05 criteria 7, 9 and 11.
jest.mock('@/lib/api', () => ({
  authApi: { me: jest.fn() },
  accountApi: { getDeletionRequest: jest.fn(), requestDeletion: jest.fn() },
}));
jest.mock('@/session/session-actions', () => ({ signOut: jest.fn() }));
jest.mock('@/notifications/push-registration', () => ({ enablePush: jest.fn(async () => 'granted') }));

function permission(granted: boolean, canAskAgain: boolean): void {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({
    granted,
    canAskAgain,
  } as unknown as Notifications.NotificationPermissionsStatus);
}

const USER: ISessionProfile = {
  sub: 'u1',
  nombre: 'Ana Pérez',
  email: 'ana@empresa.co',
  rol: 'admin',
  rolEmpresa: 'asesor',
  tenantId: 't1',
  esPrincipal: false,
  puedeGestionarAdministradores: false,
  subscriptionRequired: false,
};

function renderScreen(): Promise<unknown> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree: ReactElement = (
    <QueryClientProvider client={client}>
      <SettingsScreen />
      <PortalHost />
    </QueryClientProvider>
  );
  return render(tree);
}

function signedInAs(user: ISessionProfile, accountDeletionUrl: string | null = null): void {
  jest.mocked(authApi.me).mockResolvedValue(user);
  useSessionStore.setState({
    status: 'signed-in',
    user,
    config: {
      minAppVersion: { ios: '0.0.0', android: '0.0.0' },
      supportEmail: 'soporte@sofiapp.co',
      privacyPolicyUrl: 'https://sofiapp.co/privacidad',
      accountDeletionUrl,
    },
  });
}

describe('SettingsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(accountApi.getDeletionRequest).mockResolvedValue(null);
  });

  it('shows the profile and the legal links that are configured', async () => {
    signedInAs(USER, 'https://sofiapp.co/eliminar-cuenta');
    await renderScreen();
    expect(screen.getByText('Ana Pérez')).toBeTruthy();
    expect(screen.getByText('Asesor')).toBeTruthy();
    expect(screen.getByText('Política de privacidad')).toBeTruthy();
    expect(screen.getByText('Cómo se eliminan los datos')).toBeTruthy();
  });

  it('hides the deletion page link when it is not configured', async () => {
    signedInAs(USER);
    await renderScreen();
    expect(screen.queryByText('Cómo se eliminan los datos')).toBeNull();
  });

  it('asks for confirmation and sends the deletion request', async () => {
    signedInAs(USER);
    jest.mocked(accountApi.requestDeletion).mockResolvedValue({
      id: 'r1',
      status: 'pending',
      requestedAt: '2026-12-10T15:00:00.000Z',
    });
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Eliminar cuenta' }));
    expect(await screen.findByText('¿Eliminar tu cuenta?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Solicitar eliminación'));
    expect(accountApi.requestDeletion).toHaveBeenCalled();
    expect(await screen.findByText(/Solicitud enviada el/)).toBeTruthy();
  });

  it('with a pending request shows when it was sent', async () => {
    signedInAs(USER);
    jest.mocked(accountApi.getDeletionRequest).mockResolvedValue({
      id: 'r1',
      status: 'pending',
      requestedAt: '2026-12-10T15:00:00.000Z',
    });
    await renderScreen();
    expect(await screen.findByText(/Solicitud enviada el/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Eliminar cuenta' })).toBeNull();
  });

  it('the principal user is told to write to SofiApp, without a request button', async () => {
    signedInAs({ ...USER, esPrincipal: true });
    await renderScreen();
    expect(
      screen.getByText('Eres el usuario principal de tu empresa. Para eliminar tu cuenta escríbenos a soporte@sofiapp.co.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Eliminar cuenta' })).toBeNull();
    expect(accountApi.getDeletionRequest).not.toHaveBeenCalled();
  });

  describe('Notificaciones (MOB-08 D1)', () => {
    it('offers to turn them on, and asks only on that tap', async () => {
      permission(false, true);
      signedInAs(USER);
      await renderScreen();
      await fireEvent.press(await screen.findByRole('button', { name: 'Activar notificaciones' }));
      expect(enablePush).toHaveBeenCalled();
      expect(await screen.findByText(/^Activadas\./)).toBeTruthy();
    });

    it('when the phone denied them, leads to the system settings', async () => {
      permission(false, false);
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
      signedInAs(USER);
      await renderScreen();
      await fireEvent.press(await screen.findByRole('button', { name: 'Abrir ajustes del teléfono' }));
      expect(openSettings).toHaveBeenCalled();
      expect(enablePush).not.toHaveBeenCalled();
    });

    it('says they are on when granted', async () => {
      permission(true, false);
      signedInAs(USER);
      await renderScreen();
      expect(await screen.findByText(/^Activadas\./)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Activar notificaciones' })).toBeNull();
    });
  });

  it('«Cerrar sesión» ends the session', async () => {
    signedInAs(USER);
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(signOut).toHaveBeenCalled();
  });

  it('MOB-10: offers «Cambiar mi contraseña»', async () => {
    await renderScreen();
    expect(await screen.findByTestId('change-password')).toBeOnTheScreen();
  });

  it('MOB-10: picks the theme in Apariencia', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('theme-dark'));
    await waitFor(() => expect(useThemePreference.getState().preference).toBe('dark'));
    await fireEvent.press(screen.getByTestId('theme-system'));
    await waitFor(() => expect(useThemePreference.getState().preference).toBe('system'));
  });
});
