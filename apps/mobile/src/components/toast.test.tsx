import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { TOAST_VISIBLE_MS, Toast, showToast, useToast } from './toast';

// MOB-14 D17: the confirmation card («Lead creado»), closable with the cross.
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => useToast.setState({ toast: null }));

it('renders nothing until something is confirmed', async () => {
  await render(<Toast />);
  expect(screen.queryByTestId('toast')).toBeNull();
});

it('shows the title and the detail, and closes with the cross', async () => {
  await render(<Toast />);
  await act(async () => showToast('Lead creado', 'Laura Gómez entró al embudo.'));
  expect(screen.getByText('Lead creado')).toBeOnTheScreen();
  expect(screen.getByText('Laura Gómez entró al embudo.')).toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText('Cerrar aviso'));
  expect(screen.queryByTestId('toast')).toBeNull();
});

it('hides on its own after a few seconds', async () => {
  jest.useFakeTimers();
  try {
    await render(<Toast />);
    await act(async () => showToast('Lead creado'));
    expect(screen.getByTestId('toast')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(TOAST_VISIBLE_MS);
    });
    expect(screen.queryByTestId('toast')).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
