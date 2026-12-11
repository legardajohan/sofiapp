/** TanStack Query keys of the bell. Same prefixes the web already used: invalidating `all` refreshes all. */
export const notificationsKeys = {
  all: ['notifications'] as const,
  listRoot: ['notifications', 'list'] as const,
  list: (page: number, limit: number) => ['notifications', 'list', page, limit] as const,
  /** Mobile: the whole list paged with `useInfiniteQuery`. Under `list`, so the same invalidation reaches it. */
  infinite: (limit: number) => ['notifications', 'list', 'infinite', limit] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
};
