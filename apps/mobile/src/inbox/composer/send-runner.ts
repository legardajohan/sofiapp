import { isApiError, onMessageSent, reopeningFromError, sendWindowKeys } from '@sofiapp/api-client';
import { deviceTimeZone, formatReopening } from '@sofiapp/core';
import type { SendWindowStatusDTO } from '@sofiapp/shared/send-window';
import type { MessageDTO } from '@sofiapp/shared/inbox';
import { onlineManager } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { conversationActionsApi } from '@/lib/api';
import { queryClient } from '@/lib/query-client';
import { useSendQueue, type PendingPayload, type PendingSend } from './send-queue.store';
import { mobileErrorMessage } from '@/lib/errors';
import { askAfterFirstSend } from '@/notifications/push-registration';

// MOB-07: runs the queue. One send at a time per item; offline sends wait for the network; a
// network failure mid-send goes back to the queue with the same key (the API answers a repeat with
// the message it already sent, or 409 while the first is still running).

const inFlight = new Set<string>();

function send(item: PendingSend): Promise<MessageDTO | null> {
  const options = {
    idempotencyKey: item.idempotencyKey,
    onUploadProgress: (percent: number) => useSendQueue.getState().update(item.localId, { progress: percent }),
  };
  const p = item.payload;
  switch (p.kind) {
    case 'text':
      return conversationActionsApi.sendText(item.conversationId, p.text, options);
    case 'media':
      return conversationActionsApi.sendMedia(item.conversationId, p.file, p.caption, options);
    case 'audio':
      return conversationActionsApi.sendAudio(item.conversationId, p.file, p.durationSeconds, options);
    case 'template':
      // The template answer is `{ id, status }`: the thread refetch brings the full message.
      return conversationActionsApi
        .sendTemplate({ clienteId: item.conversationId, templateId: p.templateId, parametros: p.params }, options)
        .then(() => null);
  }
}

/** No HTTP answer (network down or timeout): worth retrying with the same key. */
function isNetworkFailure(error: unknown): boolean {
  return isApiError(error) && error.status === 0;
}

/** The first send of this key is still running on the server: try again in a moment. */
function isStillRunning(error: unknown): boolean {
  return isApiError(error) && error.status === 409;
}

const STILL_RUNNING_RETRY_MS = 3000;

/**
 * MOB-11 D8: a 423 means the company's sending hours closed. The status is refreshed (so the thread
 * shows the notice and blocks the composer) and the failure says when sending reopens.
 */
function failureMessage(error: unknown): string {
  const opening = reopeningFromError(error);
  if (opening === undefined) return mobileErrorMessage(error, 'No se pudo enviar. Inténtalo de nuevo.');
  void queryClient.invalidateQueries({ queryKey: sendWindowKeys.status });
  const timeZone = queryClient.getQueryData<SendWindowStatusDTO>(sendWindowKeys.status)?.zonaHoraria;
  return `Fuera del horario de envío. ${formatReopening(opening, timeZone ?? deviceTimeZone())}`;
}

export async function runSend(localId: string): Promise<void> {
  if (inFlight.has(localId)) return;
  const queue = useSendQueue.getState();
  const item = queue.items.find((i) => i.localId === localId);
  if (!item) return;
  if (!onlineManager.isOnline()) {
    queue.update(localId, { status: 'queued', progress: null, error: null });
    return;
  }

  inFlight.add(localId);
  queue.update(localId, {
    status: 'sending',
    progress: item.payload.kind === 'media' || item.payload.kind === 'audio' ? 0 : null,
    error: null,
  });
  try {
    const message = await send(item);
    useSendQueue.getState().remove(localId);
    onMessageSent(queryClient, item.conversationId, message);
    // MOB-08 D1: the permission is asked with context, after the first confirmed send.
    void askAfterFirstSend();
  } catch (error) {
    if (isNetworkFailure(error)) {
      useSendQueue.getState().update(localId, { status: 'queued', progress: null });
    } else if (isStillRunning(error)) {
      useSendQueue.getState().update(localId, { status: 'queued', progress: null });
      setTimeout(() => void runSend(localId), STILL_RUNNING_RETRY_MS);
    } else {
      useSendQueue.getState().update(localId, {
        status: 'failed',
        progress: null,
        error: failureMessage(error),
      });
    }
  } finally {
    inFlight.delete(localId);
  }
}

/** Queues a new send with a fresh `Idempotency-Key` and starts it. */
export function enqueueSend(conversationId: string, payload: PendingPayload): string {
  const localId = randomUUID();
  useSendQueue.getState().add({
    localId,
    conversationId,
    idempotencyKey: randomUUID(),
    payload,
    status: 'sending',
    progress: null,
    error: null,
    createdAt: new Date().toISOString(),
  });
  void runSend(localId);
  return localId;
}

/** Sends every queued item, oldest first (when the network comes back). */
export async function flushQueue(): Promise<void> {
  const queued = useSendQueue.getState().items.filter((i) => i.status === 'queued');
  for (const item of queued) await runSend(item.localId);
}

/** Flushes the queue whenever TanStack Query sees the network come back. Returns the unsubscribe. */
export function startSendQueue(): () => void {
  return onlineManager.subscribe((online) => {
    if (online) void flushQueue();
  });
}
