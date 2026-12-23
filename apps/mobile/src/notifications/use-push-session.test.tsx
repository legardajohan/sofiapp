import { act, renderHook } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import type { ReactElement, ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { devicesApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { usePendingIntent } from './pending-intent.store';
import { usePushSession } from './use-push-handlers';

// MOB-08 criteria 1, 3 and 4: what the signed-in layout does with pushes.
jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/lib/api', () => ({
  devicesApi: { register: jest.fn(async () => undefined) },
  inboxApi: { unreadCount: jest.fn(async () => ({ assignedUnread: 2 })) },
  transport: {},
}));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { eas: { projectId: 'project-1' } } } }));
jest.mock('@/session/session-actions', () => ({ currentPlatform: () => 'ios', installedVersion: () => '1.0.0' }));
jest.mock('@/session/device-id', () => ({ getDeviceId: async () => '11111111-1111-4111-8111-111111111111' }));

const ID = '64b7f0c2a1b2c3d4e5f60718';
const router = { push: jest.fn(), navigate: jest.fn() };
const client = testQueryClient();

function wrapper({ children }: { children: ReactNode }): ReactElement {
  return <TestProviders client={client}>{children}</TestProviders>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useRouter).mockReturnValue(router as unknown as ReturnType<typeof useRouter>);
  usePendingIntent.getState().clear();
});

it('never asks for the permission on its own: launching signed in only reads it', async () => {
  await renderHook(() => usePushSession(true), { wrapper });
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});

it('a tapped push waits while the session is not signed in, then opens with fresh data', async () => {
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  usePendingIntent.getState().set({ kind: 'conversation', conversationId: ID });

  const hook = await renderHook(({ signedIn }: { signedIn: boolean }) => usePushSession(signedIn), {
    wrapper,
    initialProps: { signedIn: false },
  });
  expect(router.push).not.toHaveBeenCalled();
  expect(usePendingIntent.getState().target).not.toBeNull();

  await hook.rerender({ signedIn: true });
  expect(router.push).toHaveBeenCalledWith(`/conversations/${ID}`);
  expect(invalidate).toHaveBeenCalled();
  expect(usePendingIntent.getState().target).toBeNull();
});

it('a push outside the whitelist opens the inbox', async () => {
  await renderHook(() => usePushSession(true), { wrapper });
  await act(async () => usePendingIntent.getState().set({ kind: 'inbox' }));
  expect(router.navigate).toHaveBeenCalledWith('/');
});

it('signed in with permission, registers the device and sets the badge', async () => {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({
    granted: true,
    canAskAgain: false,
  } as unknown as Notifications.NotificationPermissionsStatus);
  await renderHook(() => usePushSession(true), { wrapper });
  await act(async () => undefined);
  expect(devicesApi.register).toHaveBeenCalledWith(expect.objectContaining({ token: 'ExponentPushToken[test-token]', platform: 'ios' }));
  expect(Notifications.setBadgeCountAsync).toHaveBeenCalledWith(2);
});
