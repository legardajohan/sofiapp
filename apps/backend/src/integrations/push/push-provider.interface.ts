import type { PushData } from '@sofiapp/shared/notifications';

/**
 * Push notifications (MOB-02, ADR 0027 D8). Whoever sends depends on this interface, never on a
 * concrete provider: switching from Expo to FCM/APNs is a new implementation.
 *
 * Closed list of events, shared with the app (`@sofiapp/shared/notifications`, MOB-13): a billing
 * event does not compile (store rules M2, `02-movil.md` §5.4).
 */
export { PUSH_EVENT_TYPES } from '@sofiapp/shared/notifications';
export type { PushData, PushEventType } from '@sofiapp/shared/notifications';

/**
 * The only data that leaves to the provider besides a fixed text: event type and one id. Never the
 * message text, contact data, the note or the actor name (ADR 0006, Ley 1581).
 */
export type IPushPayload = PushData & {
  /**
   * App icon badge (MOB-08): conversations assigned to the recipient with unread messages. A number,
   * not personal data. Set by the worker right before sending, never stored in the job.
   */
  badge?: number;
};

export interface IPushTicket {
  token: string;
  ticketId: string;
}

export interface IPushSendResult {
  /** Accepted messages, to check their receipts later. */
  tickets: IPushTicket[];
  /** Tokens the provider says are no longer registered (app uninstalled): delete them. */
  invalidTokens: string[];
}

export interface IPushReceiptResult {
  invalidTokens: string[];
}

export interface IPushProvider {
  /** Throws on network or server errors so the queue retries. */
  send(tokens: readonly string[], payload: IPushPayload): Promise<IPushSendResult>;
  checkReceipts(tickets: readonly IPushTicket[]): Promise<IPushReceiptResult>;
}
