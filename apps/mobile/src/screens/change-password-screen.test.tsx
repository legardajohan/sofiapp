import { createApiError } from '@sofiapp/api-client';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { changeOwnPassword } from '@/session/change-password';
import { TestProviders, testQueryClient } from '@/test-utils';
import { ChangePasswordScreen } from './change-password-screen';

// MOB-10 criterion 9: the web's validation, the wrong current password next to its field, success.
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: jest.fn() }) }));
jest.mock('@/session/change-password', () => ({ changeOwnPassword: jest.fn() }));

const change = jest.mocked(changeOwnPassword);

async function renderScreen(): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      <ChangePasswordScreen />
    </TestProviders>,
  );
}

async function fill(actual: string, nueva: string, confirmacion: string): Promise<void> {
  await fireEvent.changeText(screen.getByTestId('password-actual'), actual);
  await fireEvent.changeText(screen.getByTestId('password-nueva'), nueva);
  await fireEvent.changeText(screen.getByTestId('password-confirmacion'), confirmacion);
  await fireEvent.press(screen.getByTestId('save-password'));
}

describe('ChangePasswordScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('validates like the web before calling the API', async () => {
    await renderScreen();
    await fill('', 'corta', 'otra');
    expect(screen.getByText('Escribe tu contraseña actual.')).toBeOnTheScreen();
    expect(screen.getByText('Usa al menos 8 caracteres.')).toBeOnTheScreen();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeOnTheScreen();
    expect(change).not.toHaveBeenCalled();
  });

  it('rejects a new password equal to the current one', async () => {
    await renderScreen();
    await fill('misma-123', 'misma-123', 'misma-123');
    expect(screen.getByText('La contraseña nueva tiene que ser distinta de la actual.')).toBeOnTheScreen();
    expect(change).not.toHaveBeenCalled();
  });

  it('shows a wrong current password next to its field', async () => {
    change.mockRejectedValue(createApiError(400, { message: 'La contraseña actual no es correcta.' }));
    await renderScreen();
    await fill('mala-123', 'nueva-1234', 'nueva-1234');
    expect(await screen.findByText('La contraseña actual no es correcta.')).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('shows a general error and keeps the form', async () => {
    change.mockRejectedValue(new Error('offline'));
    await renderScreen();
    await fill('actual-123', 'nueva-1234', 'nueva-1234');
    expect(await screen.findByText('No se pudo cambiar la contraseña. Inténtalo de nuevo.')).toBeOnTheScreen();
    expect(screen.getByTestId('save-password')).not.toBeDisabled();
  });

  it('on success goes back and confirms that this phone stays signed in', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    change.mockResolvedValue(undefined);
    await renderScreen();
    await fill('actual-123', 'nueva-1234', 'nueva-1234');
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(change).toHaveBeenCalledWith('actual-123', 'nueva-1234');
    expect(alert).toHaveBeenCalledWith('Contraseña cambiada', expect.stringContaining('sigues conectado'));
  });
});
