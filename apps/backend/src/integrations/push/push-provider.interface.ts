/**
 * Push notifications (MOB-02, ADR 0027 D8). Whoever sends depends on this interface, never on a
 * concrete provider: switching from Expo to FCM/APNs is a new implementation.
 *
 * Closed list of events: a billing event does not compile (store rules M2, `02-movil.md` §5.4).
 */
export const PUSH_EVENT_TYPES = ['message.new', 'conversation.assigned', 'conversation.handoff'] as const;
export type PushEventType = (typeof PUSH_EVENT_TYPES)[number];

/**
 * The only data that leaves to the provider besides a fixed text: event type and IDs. Never the
 * message text, contact data or actor name (ADR 0006, Ley 1581).
 */
export interface IPushPayload {
  type: PushEventType;
  conversationId: string;
  /**
   * App icon badge (MOB-08): conversations assigned to the recipient with unread messages. A number,
   * not personal data. Set by the worker right before sending, never stored in the job.
   */
  badge?: number;
}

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
