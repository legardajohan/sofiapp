import { onlineManager } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';
import { bindOnlineManager, isOnline } from '@/lib/online-manager';
import { OfflineBanner } from './offline-banner';

// MOB-06 criterion 5: offline notice driven by NetInfo through TanStack Query's onlineManager.

const netInfo = jest.requireMock('@react-native-community/netinfo') as { __emit(state: object): void };

describe('OfflineBanner', () => {
  beforeAll(() => bindOnlineManager());
  afterEach(async () => act(async () => netInfo.__emit({ isConnected: true })));

  it('appears without network and goes away when it comes back', async () => {
    await render(<OfflineBanner />);
    expect(screen.queryByText('Sin conexión')).toBeNull();

    await act(async () => netInfo.__emit({ isConnected: false }));
    expect(onlineManager.isOnline()).toBe(false);
    expect(screen.getByText('Sin conexión')).toBeTruthy();

    await act(async () => netInfo.__emit({ isConnected: true }));
    expect(screen.queryByText('Sin conexión')).toBeNull();
  });

  it('an unknown state (null) counts as online', () => {
    expect(isOnline({ isConnected: null })).toBe(true);
    expect(isOnline({ isConnected: false })).toBe(false);
  });
});
