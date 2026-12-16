import { LEAD_STAGE_CHANGED, type LeadStageChangedEvent } from '@sofiapp/shared/leads';
import {
  applyCampaignProgress,
  applyLeadEvent,
  invalidateLeads,
  applyInboxEvent,
  campaignsKeys,
  inboxKeys,
  invalidateNotifications,
  organizerKeys,
} from '@sofiapp/api-client';
import type { CampaignProgressEvent } from '@sofiapp/shared/campaigns';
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
 * MOB-13: a pending task fell due (only to its author) or someone handled one (whole tenant). Neither
 * event carries the note: they only say «ask again», for the reminder, the list and the pipeline.
 */
export function refreshOrganizer(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: organizerKeys.root });
  void queryClient.invalidateQueries({ queryKey: organizerKeys.pending });
}

/**
 * Catch up with what happened while the socket was down or the app in the background (MOB-06 D8):
 * the list and the open thread (only active queries refetch).
 */
export function refreshInbox(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
  void queryClient.invalidateQueries({ queryKey: ['thread'] });
}

/** MOB-16: campaigns move while the socket is down; only active queries refetch. */
export function refreshCampaigns(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: campaignsKeys.root });
  void queryClient.invalidateQueries({ queryKey: campaignsKeys.detailRoot });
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
    socket.on('pendiente:vencido', () => refreshOrganizer(queryClient));
    socket.on('pendiente:updated', () => refreshOrganizer(queryClient));
    // MOB-16 D8: a campaign's progress, once per batch, to the tenant room.
    socket.on('campaign:progress', (event: CampaignProgressEvent) => applyCampaignProgress(queryClient, event));
    // MOB-14 D11: someone moved a lead (here or in the web): the same refresh as the web.
    socket.on(LEAD_STAGE_CHANGED, (event: LeadStageChangedEvent) => applyLeadEvent(queryClient, event));
    // The first connection follows the initial fetch; only a REconnection may have missed events.
    socket.on('connect', () => {
      if (connectedBefore) {
        refreshInbox(queryClient);
        invalidateNotifications(queryClient);
        void queryClient.invalidateQueries({ queryKey: organizerKeys.active });
        refreshCampaigns(queryClient);
        invalidateLeads(queryClient);
      }
      connectedBefore = true;
    });
    const appState = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      refreshInbox(queryClient);
      // MOB-13: what fell due while in the background shows on return.
      void queryClient.invalidateQueries({ queryKey: organizerKeys.active });
      refreshCampaigns(queryClient);
      invalidateLeads(queryClient);
      if (!socket.connected) socket.connect();
    });

    return () => {
      appState.remove();
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [enabled, options, queryClient]);
}
