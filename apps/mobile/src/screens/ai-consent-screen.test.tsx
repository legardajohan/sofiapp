import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { acceptAiDisclosure, signOut } from '@/session/session-actions';
import { AiConsentScreen } from './ai-consent-screen';

// MOB-05 criterion 6 (Apple 5.1.2).
jest.mock('@/session/session-actions', () => ({ acceptAiDisclosure: jest.fn(), signOut: jest.fn() }));

describe('AiConsentScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('says what is sent, to whom and why', async () => {
    await render(<AiConsentScreen />);
    expect(screen.getByText('Qué datos se envían')).toBeTruthy();
    expect(screen.getByText('A quién')).toBeTruthy();
    expect(screen.getByText('Para qué')).toBeTruthy();
    expect(screen.getByText(/Gemini/)).toBeTruthy();
  });

  it('accepting records the consent', async () => {
    jest.mocked(acceptAiDisclosure).mockResolvedValue();
    await render(<AiConsentScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Aceptar y continuar' }));
    expect(acceptAiDisclosure).toHaveBeenCalled();
  });

  it('a failed save explains it and lets the user try again', async () => {
    jest.mocked(acceptAiDisclosure).mockRejectedValue(new Error('x'));
    await render(<AiConsentScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Aceptar y continuar' }));
    expect(await screen.findByText('No se pudo guardar tu respuesta. Inténtalo de nuevo.')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Aceptar y continuar' })).toBeEnabled());
  });

  it('can sign out instead', async () => {
    await render(<AiConsentScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(signOut).toHaveBeenCalled();
  });
});
