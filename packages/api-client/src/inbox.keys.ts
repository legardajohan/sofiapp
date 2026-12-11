import type { InboxFilters } from '@sofiapp/shared/inbox';

/**
 * TanStack Query keys of the inbox (MOB-06 D4). They keep the prefixes the web already used
 * (`['conversations', …]`, `['thread', id]`): many web features invalidate those prefixes, and
 * changing them would silently stop the refresh.
 */
export const inboxKeys = {
  conversationsRoot: ['conversations'] as const,
  conversations: (filters: InboxFilters) => ['conversations', filters] as const,
  thread: (conversationId: string) => ['thread', conversationId] as const,
  /** Web only (contact card and overview strip); invalidating them elsewhere is a no-op. */
  contactHistory: (conversationId: string) => ['contact-history', conversationId] as const,
  overviewRoot: ['conversation-overview'] as const,
  overview: (conversationId: string) => ['conversation-overview', conversationId] as const,
  tags: ['tags'] as const,
  users: ['users'] as const,
  inactiveUsers: ['users', 'inactivos'] as const,
};
