import { fireEvent, render, screen } from '@testing-library/react-native';
import { notificationsApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { NotificationBell, unreadBadgeText } from './notification-bell';

// MOB-10 criterion 4: the bell with and without unread notifications.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/api', () => ({ notificationsApi: { unreadCount: jest.fn() } }));

const api = jest.mocked(notificationsApi);

async function renderBell(): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      <NotificationBell />
    </TestProviders>,
  );
}

describe('NotificationBell', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the unread count', async () => {
    api.unreadCount.mockResolvedValue(3);
    await renderBell();
    expect(await screen.findByLabelText('Notificaciones, 3 sin leer')).toBeOnTheScreen();
    expect(screen.getByText('3')).toBeOnTheScreen();
  });

  it('shows no badge without unread notifications', async () => {
    api.unreadCount.mockResolvedValue(0);
    await renderBell();
    expect(await screen.findByLabelText('Notificaciones')).toBeOnTheScreen();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('caps the badge at 9+', async () => {
    expect(unreadBadgeText(9)).toBe('9');
    expect(unreadBadgeText(12)).toBe('9+');
    api.unreadCount.mockResolvedValue(25);
    await renderBell();
    expect(await screen.findByText('9+')).toBeOnTheScreen();
  });

  it('opens the notifications', async () => {
    api.unreadCount.mockResolvedValue(1);
    await renderBell();
    await fireEvent.press(screen.getByTestId('notification-bell'));
    expect(mockPush).toHaveBeenCalledWith('/notifications');
  });
});
