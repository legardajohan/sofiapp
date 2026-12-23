import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { createFakeSocket } from './__fakes__/fake-socket';
import type { RealtimeOptions } from './socket';
import { useRealtime } from './use-realtime';

// MOB-06 criteria 3 and 4: live events and catching up after a reconnection or the background.

jest.mock('@/lib/api', () => ({ transport: { refreshAccessToken: jest.fn() } }));

const LIST = ['conversations', { filtro: 'todos' }];
const THREAD = ['thread', 'c1'];

interface Setup {
  client: QueryClient;
  fake: ReturnType<typeof createFakeSocket>;
  unmount(): void;
  appState(status: AppStateStatus): void;
}

async function setup(): Promise<Setup> {
  const client = new QueryClient();
  client.setQueryData(LIST, { pages: [], pageParams: [] });
  client.setQueryData(THREAD, { pages: [], pageParams: [] });
  const fake = createFakeSocket();
  let appListener: ((s: AppStateStatus) => void) | undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appListener = listener as (s: AppStateStatus) => void;
    return { remove: jest.fn() };
  });
  const options = (): RealtimeOptions => ({
    url: 'https://api.test',
    getAccessToken: () => 'token',
    refreshAccessToken: async () => 'token',
    onAccessUnavailable: jest.fn(),
    createSocket: (() => fake.socket) as unknown as RealtimeOptions['createSocket'],
  });
  const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { unmount } = await renderHook(() => useRealtime(true, options), { wrapper });
  return { client, fake, unmount, appState: (status) => appListener?.(status) };
}

function invalidated(client: QueryClient, key: unknown[]): boolean {
  return client.getQueryState(key)?.isInvalidated ?? false;
}

describe('useRealtime', () => {
  it('MOB-10: an assignment or a bell notification refreshes the bell', async () => {
    const { client, fake } = await setup();
    for (const event of ['conversation:assigned', 'notification:new'] as const) {
      client.setQueryData(['notifications', 'unread-count'], 1);
      client.setQueryData(['notifications', 'list', 'infinite', 20], { pages: [], pageParams: [] });
      await act(async () =>
        fake.emitFromServer(event, {
          type: event,
          tenantId: 't',
          targetUserId: 'u1',
          notificationType: 'account_deletion_request',
          message: 'm',
          conversationId: 'c1',
          conversation: {},
          actor: { id: null, nombre: null },
        }),
      );
      expect(invalidated(client, ['notifications', 'unread-count'])).toBe(true);
      expect(invalidated(client, ['notifications', 'list', 'infinite', 20])).toBe(true);
    }
  });

  it('message:new refreshes the list and that thread', async () => {
    const { client, fake } = await setup();
    await act(async () => fake.emitFromServer('message:new', { tenantId: 't', conversationId: 'c1', message: {}, conversation: {} }));
    expect(invalidated(client, LIST)).toBe(true);
    expect(invalidated(client, THREAD)).toBe(true);
  });

  it('the first connection does not refetch; a reconnection catches up', async () => {
    const { client, fake } = await setup();
    await act(async () => fake.emitFromServer('connect'));
    expect(invalidated(client, LIST)).toBe(false);
    await act(async () => fake.emitFromServer('connect'));
    expect(invalidated(client, LIST)).toBe(true);
    expect(invalidated(client, THREAD)).toBe(true);
  });

  it('back in the foreground: refreshes and reconnects a dropped socket', async () => {
    const { client, fake, appState } = await setup();
    await act(async () => appState('active'));
    expect(invalidated(client, LIST)).toBe(true);
    expect(fake.connectCalls).toBe(1);
  });

  it('closes the socket when unmounted (logout)', async () => {
    const { fake, unmount } = await setup();
    await act(async () => unmount());
    expect(fake.disconnectCalls).toBe(1);
    expect(fake.listenerCount('message:new')).toBe(0);
  });
});
