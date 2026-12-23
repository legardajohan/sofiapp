import { authApi } from '@/lib/api';
import { queryClient } from '@/lib/query-client';
import { registerPushToken } from '@/notifications/push-registration';
import { getDeviceId } from '@/session/device-id';
import { secureTokenStore } from '@/session/secure-token-store';
import { currentPlatform } from '@/session/session-actions';
import { useSessionStore } from '@/session/session.store';

/**
 * MOB-10 D8: changes one's own password without leaving the app. The API ends every session (web,
 * other phones, push devices) and hands this device a new pair of tokens:
 *
 *  1. `rotatingSession` pauses the socket and makes the transport ignore a 401 of a request that left
 *     with the old token.
 *  2. The new tokens replace the old ones; the push token is registered again (the API dropped it).
 *  3. Active queries refetch with the new session.
 *
 * Throws the `ApiError` (400 = the current password is wrong) so the screen can show it. If the call
 * fails, nothing changed on the server and the session goes on.
 */
export async function changeOwnPassword(actual: string, nueva: string): Promise<void> {
  const store = useSessionStore.getState();
  store.setRotatingSession(true);
  try {
    const tokens = await authApi.mobileChangePassword({
      actual,
      nueva,
      deviceId: await getDeviceId(),
      platform: currentPlatform(),
    });
    await secureTokenStore.setTokens(tokens);
    void registerPushToken();
    void queryClient.invalidateQueries();
  } finally {
    useSessionStore.getState().setRotatingSession(false);
  }
}
