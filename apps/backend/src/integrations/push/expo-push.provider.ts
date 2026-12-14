import { env } from '../../config/env.js';
import { PUSH_CHANNEL_OF, PUSH_MESSAGES, PUSH_TITLE } from './push.messages.js';
import type {
  IPushPayload,
  IPushProvider,
  PushData,
  IPushReceiptResult,
  IPushSendResult,
  IPushTicket,
} from './push-provider.interface.js';

// Expo Push Service over its HTTP API (MOB-02). Docs: https://docs.expo.dev/push-notifications/sending-notifications/
const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
/** Expo accepts at most 100 messages per send and 1000 ids per receipts request. */
const SEND_CHUNK = 100;
const RECEIPTS_CHUNK = 1000;
const TIMEOUT_MS = 10_000;
const DEVICE_NOT_REGISTERED = 'DeviceNotRegistered';
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[^\]]+\]$/;

type FetchFn = typeof fetch;

/** What travels as `data`: the type and its one id, never the badge or anything else (MOB-13). */
export function pushDataOf(payload: IPushPayload): PushData {
  return payload.type === 'pendiente.due'
    ? { type: payload.type, pendienteId: payload.pendienteId }
    : { type: payload.type, conversationId: payload.conversationId };
}

interface ExpoErrorDetails {
  error?: string;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  details?: ExpoErrorDetails;
}

interface ExpoReceipt {
  status: 'ok' | 'error';
  details?: ExpoErrorDetails;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function postJson<T>(fetchFn: FetchFn, url: string, body: unknown): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (env.EXPO_ACCESS_TOKEN) headers['Authorization'] = `Bearer ${env.EXPO_ACCESS_TOKEN}`;

  const res = await fetchFn(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Expo push HTTP ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: unknown[] };
  // A request-level error means nothing was accepted: throw so the queue retries.
  if (json.errors?.length || json.data === undefined) throw new Error('Expo push request rejected');
  return json.data;
}

/** `fetchFn` is injectable for tests; production uses the global `fetch` of Node. */
export function createExpoPushProvider(fetchFn: FetchFn = fetch): IPushProvider {
  return {
    async send(tokens: readonly string[], payload: IPushPayload): Promise<IPushSendResult> {
      const result: IPushSendResult = { tickets: [], invalidTokens: [] };
      const valid = tokens.filter((t) => EXPO_TOKEN.test(t));
      result.invalidTokens.push(...tokens.filter((t) => !EXPO_TOKEN.test(t)));

      for (const group of chunk(valid, SEND_CHUNK)) {
        const messages = group.map((to) => ({
          to,
          title: PUSH_TITLE,
          body: PUSH_MESSAGES[payload.type],
          data: pushDataOf(payload),
          channelId: PUSH_CHANNEL_OF[payload.type],
          ...(payload.badge === undefined ? {} : { badge: payload.badge }),
          sound: 'default',
          priority: 'high',
        }));
        const tickets = await postJson<ExpoTicket[]>(fetchFn, SEND_URL, messages);
        tickets.forEach((ticket, i) => {
          const token = group[i];
          if (token === undefined) return;
          if (ticket.status === 'ok' && ticket.id) result.tickets.push({ token, ticketId: ticket.id });
          else if (ticket.details?.error === DEVICE_NOT_REGISTERED) result.invalidTokens.push(token);
        });
      }
      return result;
    },

    async checkReceipts(tickets: readonly IPushTicket[]): Promise<IPushReceiptResult> {
      const invalidTokens: string[] = [];
      for (const group of chunk(tickets, RECEIPTS_CHUNK)) {
        const receipts = await postJson<Record<string, ExpoReceipt>>(fetchFn, RECEIPTS_URL, {
          ids: group.map((t) => t.ticketId),
        });
        for (const t of group) {
          const receipt = receipts[t.ticketId];
          if (receipt?.status === 'error' && receipt.details?.error === DEVICE_NOT_REGISTERED) {
            invalidTokens.push(t.token);
          }
        }
      }
      return { invalidTokens };
    },
  };
}
