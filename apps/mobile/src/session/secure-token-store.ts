import * as SecureStore from 'expo-secure-store';
import type { TokenStore } from '@sofiapp/api-client';
import type { IMobileTokens } from '@sofiapp/shared/auth';

// MOB-05 (apps/mobile/CLAUDE.md §5.2): the access token lives only in memory; the refresh token in
// the secure store (Keychain / Keystore). Never in AsyncStorage, never logged.

export const REFRESH_TOKEN_KEY = 'sofiapp.refreshToken';

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  // Background refresh after the first unlock; never synced to other devices.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let accessToken: string | null = null;

export const secureTokenStore: TokenStore = {
  getAccessToken: () => accessToken,
  getRefreshToken: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY, SECURE_OPTIONS),
  async setTokens(tokens: IMobileTokens): Promise<void> {
    accessToken = tokens.accessToken;
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken, SECURE_OPTIONS);
  },
  async clear(): Promise<void> {
    accessToken = null;
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY, SECURE_OPTIONS);
  },
};
