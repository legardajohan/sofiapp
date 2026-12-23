import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { isApiError } from '@sofiapp/api-client';
import { isBelowMinimum } from '@sofiapp/core';
import { AI_DISCLOSURE_VERSION, type IAppConfig } from '@sofiapp/shared/account';
import type { MobilePlatform } from '@sofiapp/shared/auth';
import { accountApi, appConfigApi, authApi } from '@/lib/api';
import { queryClient } from '@/lib/query-client';
import { clearNotifications } from '@/notifications/badge';
import { usePendingIntent } from '@/notifications/pending-intent.store';
import { getDeviceId } from '@/session/device-id';
import { secureTokenStore } from '@/session/secure-token-store';
import { useSessionStore } from '@/session/session.store';

// MOB-05: the session flow. Screens call these; only these touch the tokens.

export function currentPlatform(): MobilePlatform {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

/** Installed version as the stores show it; `0.0.0` if unknown (never blocks, see `isBelowMinimum`). */
export function installedVersion(): string {
  return Application.nativeApplicationVersion ?? '0.0.0';
}

async function loadConfig(): Promise<IAppConfig | null> {
  try {
    return await appConfigApi.get();
  } catch {
    // Criterion 10: without the config the app goes on.
    return null;
  }
}

/** After login or on restore: who is this, can they work, did they accept the AI disclosure. */
async function resolveSession(): Promise<void> {
  const store = useSessionStore.getState();
  try {
    const me = await authApi.me();
    // The superadmin has no mobile app (ADR 0027 D9).
    if (me.rol !== 'admin' || !me.tenantId) {
      await signOut();
      return;
    }
    if (me.subscriptionRequired) {
      store.setSession(me, 'access-unavailable');
      return;
    }
    const consent = await accountApi.getAiConsent();
    store.setSession(me, consent.acceptedVersion === consent.currentVersion ? 'signed-in' : 'needs-ai-consent');
  } catch (error) {
    // 401 and 402: the transport already moved the session (login or access unavailable).
    if (isApiError(error) && (error.status === 401 || error.status === 402)) return;
    store.setStatus('offline');
  }
}

/** Once per launch (and on «Reintentar»): minimum version, stored session, consent. */
export async function bootstrap(): Promise<void> {
  const store = useSessionStore.getState();
  store.setStatus('booting');
  const config = await loadConfig();
  store.setConfig(config);
  if (config && isBelowMinimum(installedVersion(), config.minAppVersion[currentPlatform()])) {
    store.setStatus('update-required');
    return;
  }
  const refreshToken = await secureTokenStore.getRefreshToken();
  if (!refreshToken) {
    store.signedOut();
    return;
  }
  await resolveSession();
}

/** Throws the `ApiError` of the login so the screen can explain it. */
export async function signIn(email: string, password: string): Promise<void> {
  const deviceId = await getDeviceId();
  const response = await authApi.mobileLogin({ email, password, deviceId, platform: currentPlatform() });
  await secureTokenStore.setTokens(response);
  await resolveSession();
}

/**
 * Criterion 11: revokes the session and drops the device on the API, then forgets everything local.
 * Without network the local part still happens.
 */
export async function signOut(): Promise<void> {
  const refreshToken = await secureTokenStore.getRefreshToken();
  if (refreshToken) {
    try {
      await authApi.mobileLogout(refreshToken);
    } catch {
      // Offline or API down: the session still ends on this phone.
    }
  }
  // MOB-08 criterion 7: the API dropped this device's token above; nothing of this user stays shown.
  await clearNotifications();
  usePendingIntent.getState().clear();
  await secureTokenStore.clear();
  queryClient.clear();
  useSessionStore.getState().signedOut();
}

/** Accepts the current AI disclosure text (MOB-05 D4) and opens the inbox. */
export async function acceptAiDisclosure(): Promise<void> {
  await accountApi.acceptAiConsent({
    textVersion: AI_DISCLOSURE_VERSION,
    platform: currentPlatform(),
    appVersion: installedVersion(),
  });
  useSessionStore.getState().setStatus('signed-in');
}
