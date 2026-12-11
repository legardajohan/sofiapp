import { applyInboxEvent, inboxKeys, invalidateNotifications } from '@sofiapp/api-client';
import { INBOX_EVENT_NAMES, type InboxEventMap, type InboxRealtimeEvent } from '@sofiapp/shared/inbox';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getSocketOrigin } from '@/config/env';
import { transport } from '@/lib/api';
import { scheduleBadgeSync } from '@/notifications/badge';
import { secureTokenStore } from '@/session/secure-token-store';
import { useSessionStore } from '@/session/session.store';
import { openRealtime, type RealtimeOptions } from './socket';

/**
 * Catch up with what happened while the socket was down or the app in the background (MOB-06 D8):
 * the list and the open thread (only active queries refetch).
 */
export function refreshInbox(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
  void queryClient.invalidateQueries({ queryKey: ['thread'] });
}

function defaultOptions(): RealtimeOptions {
  return {
    url: getSocketOrigin(),
    getAccessToken: () => secureTokenStore.getAccessToken(),
    refreshAccessToken: () => transport.refreshAccessToken(),
    onAccessUnavailable: () => useSessionStore.getState().setStatus('access-unavailable'),
  };
}

/**
 * Live inbox while signed in (MOB-06 D5, D7, D8). Mounted once in the `(app)` layout; the socket
 * closes when the layout unmounts (logout, access unavailable).
 */
export function useRealtime(enabled: boolean, options: () => RealtimeOptions = defaultOptions): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const socket = openRealtime(options());
    let connectedBefore = false;

    for (const type of INBOX_EVENT_NAMES) {
      socket.on(type, (payload: InboxEventMap[typeof type]) => {
        applyInboxEvent(queryClient, { type, payload } as InboxRealtimeEvent);
        // MOB-08 D6: a new message, a read or an assignment may change the icon badge.
        scheduleBadgeSync();
      });
    }
    // MOB-10 D6: an assignment or a bell notification (both only to this user's room) refresh the bell.
    socket.on('conversation:assigned', () => invalidateNotifications(queryClient));
    socket.on('notification:new', () => invalidateNotifications(queryClient));
    // The first connection follows the initial fetch; only a REconnection may have missed events.
    socket.on('connect', () => {
      if (connectedBefore) {
        refreshInbox(queryClient);
        invalidateNotifications(queryClient);
      }
      connectedBefore = true;
    });
    const appState = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      refreshInbox(queryClient);
      if (!socket.connected) socket.connect();
    });

    return () => {
      appState.remove();
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [enabled, options, queryClient]);
}
