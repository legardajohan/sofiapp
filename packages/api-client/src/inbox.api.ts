import type {
  ConversationDTO,
  InboxFilters,
  MessageDTO,
  Paginated,
  TagDTO,
  TenantUserDTO,
  ThreadQuery,
  UnreadCountDTO,
} from '@sofiapp/shared/inbox';
import type { HttpTransport } from './transport.js';

/** Page size of the inbox list; the backend default too. */
export const CONVERSATIONS_PAGE_SIZE = 20;
/** Page size of the thread; the backend default too. */
export const MESSAGES_PAGE_SIZE = 50;

export interface InboxApi {
  /** Conversations the backend shows the caller (MOB-06 D1), newest activity first. */
  listConversations(filters: InboxFilters, page?: number): Promise<Paginated<ConversationDTO>>;
  /** A page of the thread, oldest to newest. With `before`, the messages before that one (D2). */
  listMessages(conversationId: string, query?: ThreadQuery): Promise<Paginated<MessageDTO>>;
  /** Clears the unread counter. */
  markConversationRead(conversationId: string): Promise<ConversationDTO>;
  listTags(): Promise<TagDTO[]>;
  /**
   * Company users; `active: false` lists the deactivated ones (filters only, AUTH-06). The endpoint
   * returns the full user; `T` lets a client that reads more fields (the web) say so.
   */
  listTenantUsers<T extends TenantUserDTO = TenantUserDTO>(options?: { active?: boolean }): Promise<T[]>;
  /** Conversations assigned to the caller with unread messages: the app icon badge (MOB-08). */
  unreadCount(): Promise<UnreadCountDTO>;
}

type QueryValue = string | number | undefined;

/**
 * `?a=1&b=x` from the defined values. Built by hand: React Native's `URLSearchParams` is incomplete,
 * and this package must behave the same on the web and on mobile.
 */
export function toQueryString(params: Record<string, QueryValue>): string {
  const parts = Object.entries(params)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

/** Inbox and thread, read only (MOB-06). User and tenant always come from the token (rule 2). */
export function createInboxApi(transport: HttpTransport): InboxApi {
  return {
    listConversations: (filters, page = 1) =>
      transport.request<Paginated<ConversationDTO>>({
        method: 'GET',
        path: `/conversations${toQueryString({
          filtro: filters.filtro,
          asignadoA: filters.asignadoA,
          estado: filters.estado,
          etiqueta: filters.etiqueta,
          q: filters.q?.trim(),
          page,
          limit: CONVERSATIONS_PAGE_SIZE,
        })}`,
      }),
    listMessages: (conversationId, query = {}) =>
      transport.request<Paginated<MessageDTO>>({
        method: 'GET',
        path: `/conversations/${encodeURIComponent(conversationId)}/messages${toQueryString({
          limit: query.limit ?? MESSAGES_PAGE_SIZE,
          before: query.before,
        })}`,
      }),
    markConversationRead: (conversationId) =>
      transport.request<ConversationDTO>({
        method: 'PATCH',
        path: `/conversations/${encodeURIComponent(conversationId)}/read`,
      }),
    listTags: () => transport.request<TagDTO[]>({ method: 'GET', path: '/tags' }),
    listTenantUsers: <T extends TenantUserDTO = TenantUserDTO>(options: { active?: boolean } = {}) =>
      transport.request<T[]>({
        method: 'GET',
        path: `/users${toQueryString({ activo: options.active === false ? 'false' : undefined })}`,
      }),
    unreadCount: () => transport.request<UnreadCountDTO>({ method: 'GET', path: '/conversations/unread-count' }),
  };
}
