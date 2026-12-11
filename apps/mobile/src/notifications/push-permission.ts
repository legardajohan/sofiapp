import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

// MOB-08 D1–D2: the permission is asked with context (after the first confirmed send, or from
// Ajustes), never at launch. On Android 13+ creating the first channel shows the system dialog, so the
// channels are created right before asking, not at startup.

/** Same ids the API sends as `channelId` (`push.messages.ts` of the backend). */
export const ANDROID_CHANNELS = [
  { id: 'messages', name: 'Mensajes nuevos' },
  { id: 'assignments', name: 'Asignaciones' },
  { id: 'reminders', name: 'Recordatorios' },
] as const;

export type PushPermission = 'granted' | 'undetermined' | 'denied';

async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  for (const channel of ANDROID_CHANNELS) {
    await Notifications.setNotificationChannelAsync(channel.id, {
      name: channel.name,
      importance: AndroidImportance.HIGH,
      // Nothing of the contact shows on the lock screen: the text is already generic (criterion 2).
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    });
  }
}

function toPermission(result: Notifications.NotificationPermissionsStatus): PushPermission {
  if (result.granted) return 'granted';
  return result.canAskAgain ? 'undetermined' : 'denied';
}

export async function getPushPermission(): Promise<PushPermission> {
  return toPermission(await Notifications.getPermissionsAsync());
}

/** Asks only when the system still allows it; otherwise answers the current state. */
export async function requestPushPermission(): Promise<PushPermission> {
  const current = await getPushPermission();
  if (current !== 'undetermined') return current;
  await ensureChannels();
  return toPermission(await Notifications.requestPermissionsAsync());
}
