import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

// One UUID per install, sent with the mobile login (MOB-01) and the device registration (MOB-02).
// Logging out keeps it: it identifies the install, not the session.

const DEVICE_ID_KEY = 'sofiapp.deviceId';

let cached: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  const stored = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (stored) {
    cached = stored;
    return stored;
  }
  const created = Crypto.randomUUID();
  await SecureStore.setItemAsync(DEVICE_ID_KEY, created);
  cached = created;
  return created;
}
