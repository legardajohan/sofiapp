import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { devicesApi } from '@/lib/api';
import { getDeviceId } from '@/session/device-id';
import { currentPlatform, installedVersion } from '@/session/session-actions';
import { getPushPermission, requestPushPermission, type PushPermission } from './push-permission';

// MOB-08 D3: with permission and a session, the Expo token goes to `POST /devices` on each launch and
// whenever it rotates. Sign-out drops it on the API (`/auth/mobile/logout`).

function easProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const id = extra?.eas?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** Registers this device for pushes of the signed-in user. Silent when it cannot (emulator, no permission). */
export async function registerPushToken(): Promise<boolean> {
  if (!Device.isDevice) return false;
  const projectId = easProjectId();
  if (!projectId) return false;
  if ((await getPushPermission()) !== 'granted') return false;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await devicesApi.register({
      deviceId: await getDeviceId(),
      platform: currentPlatform(),
      token,
      appVersion: installedVersion(),
    });
    return true;
  } catch {
    // Offline or push service down: the next launch registers again.
    return false;
  }
}

/** The native token rotates (reinstall, FCM refresh): register the new one. Returns the unsubscribe. */
export function watchPushToken(): () => void {
  const subscription = Notifications.addPushTokenListener(() => {
    void registerPushToken();
  });
  return () => subscription.remove();
}

let askedAfterSend = false;

/** D1: after the first confirmed send of this app run, ask once (if the system still lets us). */
export async function askAfterFirstSend(): Promise<void> {
  if (askedAfterSend) return;
  askedAfterSend = true;
  if ((await getPushPermission()) !== 'undetermined') return;
  await enablePush();
}

/** From Ajustes › Notificaciones (and MOB-10's bell): ask, and register when granted. */
export async function enablePush(): Promise<PushPermission> {
  const permission = await requestPushPermission();
  if (permission === 'granted') await registerPushToken();
  return permission;
}

/** Test helper: a new app run. */
export function resetPushPromptForTests(): void {
  askedAfterSend = false;
}
