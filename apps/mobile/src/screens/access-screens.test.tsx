import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';
import { bootstrap, signOut } from '@/session/session-actions';
import { useSessionStore } from '@/session/session.store';
import { AccessUnavailableScreen } from './access-unavailable-screen';
import { StartupScreen } from './startup-screen';
import { UpdateRequiredScreen } from './update-required-screen';

// MOB-05 criteria 2, 4, 5 and 10.
jest.mock('@/session/session-actions', () => ({ signOut: jest.fn(), bootstrap: jest.fn() }));

describe('AccessUnavailableScreen (criterion 4)', () => {
  it('shows only the single message and «Cerrar sesión»', async () => {
    await render(<AccessUnavailableScreen />);
    expect(screen.getByText('Tu acceso no está disponible.')).toBeTruthy();
    expect(screen.getByText('Contacta al administrador de tu empresa.')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(signOut).toHaveBeenCalled();
  });

  it('never talks about plans or payments (criterion 5)', async () => {
    await render(<AccessUnavailableScreen />);
    expect(screen.queryByText(/plan|suscrip|pag|web/i)).toBeNull();
  });
});

describe('UpdateRequiredScreen (criterion 10)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('on Android opens the store page of the installed app', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<UpdateRequiredScreen />);
    expect(screen.getByText('Actualiza la app')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ir a la tienda' }));
    expect(open).toHaveBeenCalledWith('market://details?id=co.sofiapp.app.dev');
  });

  it('on iOS without an App Store id (until MOB-09) shows no button', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<UpdateRequiredScreen />);
    expect(screen.getByText('Actualiza la app')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('StartupScreen (criterion 2)', () => {
  it('while booting shows the brand and the loader', async () => {
    useSessionStore.setState({ status: 'booting' });
    await render(<StartupScreen />);
    expect(screen.getByRole('image', { name: 'SofiApp' })).toBeTruthy();
    expect(screen.getByLabelText('Cargando')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offline offers a retry that runs the session check again', async () => {
    useSessionStore.setState({ status: 'offline' });
    await render(<StartupScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(bootstrap).toHaveBeenCalled();
  });
});
