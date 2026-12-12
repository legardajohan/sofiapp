import type { InboxFilters } from '@sofiapp/shared/inbox';

/**
 * TanStack Query keys of the inbox (MOB-06 D4). They keep the prefixes the web already used
 * (`['conversations', …]`, `['thread', id]`): many web features invalidate those prefixes, and
 * changing them would silently stop the refresh.
 */
export const inboxKeys = {
  conversationsRoot: ['conversations'] as const,
  conversations: (filters: InboxFilters) => ['conversations', filters] as const,
  /** MOB-08: under `conversations`, so every inbox invalidation refreshes the badge too. */
  unreadCount: ['conversations', 'unread-count'] as const,
  thread: (conversationId: string) => ['thread', conversationId] as const,
  /** Web only (contact card); invalidating it elsewhere is a no-op. */
  contactHistory: (conversationId: string) => ['contact-history', conversationId] as const,
  /** The web's overview strip and, since MOB-11, the mobile thread's header. */
  overviewRoot: ['conversation-overview'] as const,
  overview: (conversationId: string) => ['conversation-overview', conversationId] as const,
  tags: ['tags'] as const,
  users: ['users'] as const,
  inactiveUsers: ['users', 'inactivos'] as const,
  // MOB-07. Own keys where the cached shape differs from the web's (`['templates', 'approved']` holds
  // the raw page; `['estados']` every stage): invalidating those prefixes still reaches these.
  sendableTemplates: ['templates', 'sendable'] as const,
  activeStages: ['estados', 'active'] as const,
  lead: (leadId: string) => ['lead', leadId] as const,
  leadsRoot: ['leads'] as const,
  audioConfig: ['config-audio'] as const,
};
