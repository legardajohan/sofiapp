import * as Notifications from 'expo-notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { organizerKeys } from '@sofiapp/api-client';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { queryClient } from '@/lib/query-client';
import { refreshInbox } from '@/realtime/use-realtime';
import { syncBadge } from './badge';
import { useForeground } from './foreground.store';
import { usePendingIntent } from './pending-intent.store';
import { registerPushToken, watchPushToken } from './push-registration';
import { hrefForTarget, isPushEventType, PUSH_TEXTS, targetForPush } from './push-routing';

// MOB-08: who listens to what.
// - Root layout (`usePushResponses`): a tapped push, also the one that launched a closed app. It only
//   stores the target: the session decides whether it may open (D4).
// - `(app)` layout (`usePushSession`): while signed in, the token, the badge, the foreground banner
//   and the consumption of the stored target.

// D5: the system never shows an alert while the app is open; the badge still updates.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

let lastHandledResponse: string | null = null;

/** Stores where a tapped push leads. The cold-start response and the listener may report the same one. */
export function handleNotificationResponse(response: Notifications.NotificationResponse): void {
  const id = response.notification.request.identifier;
  if (id === lastHandledResponse) return;
  lastHandledResponse = id;
  usePendingIntent.getState().set(targetForPush(response.notification.request.content.data));
}

/**
 * A push received with the app open: a banner, unless it is about the conversation on screen. A due
 * reminder (MOB-13 D11) has no banner: the in-app reminder already shows it, so it only refreshes.
 */
export function handleForegroundNotification(notification: Notifications.Notification): void {
  const data = notification.request.content.data as Record<string, unknown> | null;
  const target = targetForPush(data);
  if (target.kind === 'pending') {
    void queryClient.invalidateQueries({ queryKey: organizerKeys.active });
    return;
  }
  const foreground = useForeground.getState();
  if (target.kind === 'conversation' && target.conversationId === foreground.activeConversationId) return;
  const type = data?.type;
  foreground.show(isPushEventType(type) ? PUSH_TEXTS[type] : 'Tienes una novedad en la bandeja', target);
}

/** Root layout: tapped pushes, from the first frame. */
export function usePushResponses(): void {
  useEffect(() => {
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handleNotificationResponse(response);
    });
    const subscription = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);
    return () => subscription.remove();
  }, []);
}

/** `(app)` layout: everything that needs a signed-in user. */
export function usePushSession(enabled: boolean): void {
  const queryClient = useQueryClient();
  const router = useRouter();
  const target = usePendingIntent((s) => s.target);

  useEffect(() => {
    if (!enabled) return;
    void registerPushToken();
    void syncBadge();
    const stopWatching = watchPushToken();
    const received = Notifications.addNotificationReceivedListener((notification) => {
      handleForegroundNotification(notification);
      void syncBadge();
    });
    const appState = AppState.addEventListener('change', (status) => {
      if (status === 'active') void syncBadge();
    });
    return () => {
      stopWatching();
      received.remove();
      appState.remove();
    };
  }, [enabled]);

  // D4 and criterion 4: open the stored target only signed in, with fresh inbox and thread.
  useEffect(() => {
    if (!enabled || !target) return;
    const next = usePendingIntent.getState().take();
    if (!next) return;
    refreshInbox(queryClient);
    if (next.kind === 'inbox') router.navigate('/');
    else router.push(hrefForTarget(next));
  }, [enabled, target, queryClient, router]);
}
