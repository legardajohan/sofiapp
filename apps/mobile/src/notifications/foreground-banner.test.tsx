import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { BANNER_VISIBLE_MS, ForegroundBanner } from './foreground-banner';
import { useForeground } from './foreground.store';

// MOB-08 criterion 5: the in-app banner.
jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const ID = '64b7f0c2a1b2c3d4e5f60718';
const router = { push: jest.fn(), navigate: jest.fn() };

beforeEach(() => {
  jest.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>);
  router.push.mockReset();
  router.navigate.mockReset();
  useForeground.setState({ banner: null });
});

it('renders nothing without a push', async () => {
  await render(<ForegroundBanner />);
  expect(screen.queryByText('Toca para abrir')).toBeNull();
});

it('opens the conversation of the push and hides', async () => {
  await render(<ForegroundBanner />);
  await act(async () => useForeground.getState().show('Tienes un mensaje nuevo', { kind: 'conversation', conversationId: ID }));
  await fireEvent.press(screen.getByLabelText('Tienes un mensaje nuevo. Abrir'));
  expect(router.push).toHaveBeenCalledWith(`/conversations/${ID}`);
  expect(useForeground.getState().banner).toBeNull();
});

it('closes with the cross and on its own after a few seconds', async () => {
  jest.useFakeTimers();
  try {
    await render(<ForegroundBanner />);
    await act(async () => useForeground.getState().show('Te asignaron una conversación', { kind: 'inbox' }));
    await fireEvent.press(screen.getByLabelText('Cerrar aviso'));
    expect(useForeground.getState().banner).toBeNull();

    await act(async () => useForeground.getState().show('Te asignaron una conversación', { kind: 'inbox' }));
    await act(async () => {
      jest.advanceTimersByTime(BANNER_VISIBLE_MS);
    });
    expect(useForeground.getState().banner).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
