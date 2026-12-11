import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createApiError } from '@sofiapp/api-client';
import { signIn } from '@/session/session-actions';
import { LoginScreen } from './login-screen';

// MOB-05 criteria 1 and 3.
jest.mock('@/session/session-actions', () => ({ signIn: jest.fn() }));

const mockedSignIn = jest.mocked(signIn);

async function fill(email: string, password: string): Promise<void> {
  await fireEvent.changeText(screen.getByLabelText('Correo'), email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
}

describe('LoginScreen', () => {
  beforeEach(() => mockedSignIn.mockReset());

  it('shows the brand lockup and tagline of the web login', async () => {
    await render(<LoginScreen />);
    expect(screen.getByRole('image', { name: 'SofiApp' })).toBeTruthy();
    expect(screen.getByText('Compra fácil, vende más.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Iniciar sesión' })).toBeTruthy();
  });

  it('validates with the shared schema before calling the API', async () => {
    await render(<LoginScreen />);
    await fill('no-es-correo', '');
    expect(screen.getByText('Escribe un correo válido.')).toBeTruthy();
    expect(screen.getByText('Escribe tu contraseña.')).toBeTruthy();
    expect(mockedSignIn).not.toHaveBeenCalled();
  });

  it('signs in with the trimmed email', async () => {
    mockedSignIn.mockResolvedValue();
    await render(<LoginScreen />);
    await fill('  ana@empresa.co ', 'secret');
    await waitFor(() => expect(mockedSignIn).toHaveBeenCalledWith('ana@empresa.co', 'secret'));
  });

  it.each([
    [401, 'El correo o la contraseña no son correctos.'],
    [403, 'Esta app es para usuarios de empresa.'],
    [429, 'Demasiados intentos. Espera unos minutos.'],
    [0, 'No se pudo conectar con el servidor. Revisa tu conexión.'],
  ])('a %i shows its own message, never the server text', async (status, message) => {
    mockedSignIn.mockRejectedValue(createApiError(status, { message: 'texto del servidor' }));
    await render(<LoginScreen />);
    await fill('ana@empresa.co', 'secret');
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText('texto del servidor')).toBeNull();
  });

  it('shows and hides the password', async () => {
    await render(<LoginScreen />);
    expect(screen.getByLabelText('Contraseña').props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña').props.secureTextEntry).toBe(false);
  });
});
