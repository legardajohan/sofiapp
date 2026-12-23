import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { devicesApi, inboxApi } from '@/lib/api';
import { clearNotifications, syncBadge } from './badge';
import { useForeground } from './foreground.store';
import { usePendingIntent } from './pending-intent.store';
import { requestPushPermission } from './push-permission';
import { askAfterFirstSend, registerPushToken, resetPushPromptForTests } from './push-registration';
import { handleForegroundNotification, handleNotificationResponse } from './use-push-handlers';

// MOB-08: permission, registration, badge and what a received or tapped push does.
jest.mock('@/lib/api', () => ({
  devicesApi: { register: jest.fn(async () => undefined) },
  inboxApi: { unreadCount: jest.fn(async () => ({ assignedUnread: 3 })) },
}));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { eas: { projectId: 'project-1' } } } }));
jest.mock('@/session/session-actions', () => ({ currentPlatform: () => 'android', installedVersion: () => '1.2.3' }));
jest.mock('@/session/device-id', () => ({ getDeviceId: async () => '11111111-1111-4111-8111-111111111111' }));

const notifications = jest.mocked(Notifications);
const ID = '64b7f0c2a1b2c3d4e5f60718';

function granted(value: boolean): void {
  notifications.getPermissionsAsync.mockResolvedValue({
    granted: value,
    canAskAgain: !value,
    status: value ? 'granted' : 'undetermined',
  } as unknown as Notifications.NotificationPermissionsStatus);
}

function pushWith(data: Record<string, unknown>, identifier = 'n1'): Notifications.Notification {
  return { request: { identifier, content: { data } } } as unknown as Notifications.Notification;
}

beforeEach(() => {
  jest.clearAllMocks();
  resetPushPromptForTests();
  usePendingIntent.getState().clear();
  useForeground.setState({ banner: null, activeConversationId: null });
});

describe('permission (D1, D2)', () => {
  it('creates the Android channels right before asking', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    granted(false);
    await requestPushPermission();
    const channels = notifications.setNotificationChannelAsync.mock.calls.map(([id]) => id);
    expect(channels).toEqual(['messages', 'assignments', 'reminders']);
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });

  it('asks after the first confirmed send only once per run, and registers when granted', async () => {
    granted(false);
    notifications.requestPermissionsAsync.mockImplementation(async () => {
      granted(true);
      return { granted: true, canAskAgain: false, status: 'granted' } as unknown as Notifications.NotificationPermissionsStatus;
    });
    await askAfterFirstSend();
    await askAfterFirstSend();
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(devicesApi.register).toHaveBeenCalledWith({
      deviceId: '11111111-1111-4111-8111-111111111111',
      platform: 'android',
      token: 'ExponentPushToken[test-token]',
      appVersion: '1.2.3',
    });
  });

  it('never asks when the user already decided', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as unknown as Notifications.NotificationPermissionsStatus);
    await askAfterFirstSend();
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('registration (D3)', () => {
  it('does not register without permission', async () => {
    granted(false);
    expect(await registerPushToken()).toBe(false);
    expect(devicesApi.register).not.toHaveBeenCalled();
  });

  it('a failed register is silent', async () => {
    granted(true);
    jest.mocked(devicesApi.register).mockRejectedValueOnce(new Error('offline'));
    expect(await registerPushToken()).toBe(false);
  });
});

describe('badge (D6, criterion 7)', () => {
  it('sets the count of assigned unread conversations', async () => {
    await syncBadge();
    expect(inboxApi.unreadCount).toHaveBeenCalled();
    expect(notifications.setBadgeCountAsync).toHaveBeenCalledWith(3);
  });

  it('keeps the last badge when the API fails', async () => {
    jest.mocked(inboxApi.unreadCount).mockRejectedValueOnce(new Error('offline'));
    await expect(syncBadge()).resolves.toBeUndefined();
    expect(notifications.setBadgeCountAsync).not.toHaveBeenCalled();
  });

  it('on sign-out clears the badge and the shown notifications', async () => {
    await clearNotifications();
    expect(notifications.setBadgeCountAsync).toHaveBeenCalledWith(0);
    expect(notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
  });
});

describe('a tapped push (D4)', () => {
  it('stores the allowed target once, even if reported twice', () => {
    const response = { notification: pushWith({ type: 'message.new', conversationId: ID }, 'tap-1') } as Notifications.NotificationResponse;
    handleNotificationResponse(response);
    expect(usePendingIntent.getState().take()).toEqual({ kind: 'conversation', conversationId: ID });
    handleNotificationResponse(response);
    expect(usePendingIntent.getState().target).toBeNull();
  });

  it('stores the inbox for anything outside the whitelist', () => {
    handleNotificationResponse({ notification: pushWith({ type: 'x', url: 'sofiapp://billing' }, 'tap-2') } as Notifications.NotificationResponse);
    expect(usePendingIntent.getState().target).toEqual({ kind: 'inbox' });
  });
});

describe('a push in the foreground (D5)', () => {
  it('shows the fixed text of its type, never the server text', () => {
    handleForegroundNotification(pushWith({ type: 'conversation.assigned', conversationId: ID, body: 'Ana: hola' }));
    expect(useForeground.getState().banner).toMatchObject({
      text: 'Te asignaron una conversación',
      target: { kind: 'conversation', conversationId: ID },
    });
  });

  it('shows nothing when that conversation is on screen', () => {
    useForeground.getState().setActiveConversation(ID);
    handleForegroundNotification(pushWith({ type: 'message.new', conversationId: ID }));
    expect(useForeground.getState().banner).toBeNull();
  });
});
