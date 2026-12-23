import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { applyInboxEvent } from '@sofiapp/api-client';
import {
  INBOX_EVENT_NAMES,
  type InboxEventMap,
  type InboxRealtimeEvent,
} from '@sofiapp/shared/inbox';
import { getSocket } from '../../../lib/socket.js';

/**
 * Suscribe la bandeja al gateway Socket.IO: cada evento actualiza la caché de TanStack Query
 * para que la lista y el hilo se actualicen en vivo, sin recargar. El toast de
 * `conversation:assigned` y la campanita viven en `useNotificationsRealtime` (HU-NOTIF-01).
 *
 * NO es dueño de la conexión (HU-NOTIF-01): `getSocket()` solo toma la instancia ya abierta por
 * `useNotificationsRealtime` (montado en `AppLayout`), y el cleanup no la desconecta — si lo hiciera,
 * salir de `/inbox` cortaría también las notificaciones en el resto de la app.
 */
export function useInboxRealtime(): void {
  const qc = useQueryClient();

  useEffect(() => {
    const socket = getSocket();
    // MOB-06 D5: what each event refreshes is the shared rule in `@sofiapp/api-client`, the same
    // one the mobile app applies (lists, thread, contact card, overview strip; `message:updated`
    // written into the cached pages instead of refetching).
    const subscriptions = INBOX_EVENT_NAMES.map((type) => {
      const handler = (payload: InboxEventMap[typeof type]): void =>
        applyInboxEvent(qc, { type, payload } as InboxRealtimeEvent);
      socket.on(type, handler);
      return { type, handler };
    });

    return () => {
      for (const { type, handler } of subscriptions) socket.off(type, handler);
    };
  }, [qc]);
}
