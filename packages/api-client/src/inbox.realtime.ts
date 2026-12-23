import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import type { InboxRealtimeEvent, MessageDTO, Paginated } from '@sofiapp/shared/inbox';
import { inboxKeys } from './inbox.keys.js';

/** The cached thread: pages of `GET /conversations/:id/messages`, newest page first. */
export type ThreadData = InfiniteData<Paginated<MessageDTO>>;

/** Replaces one message by id inside the cached thread pages; returns the same object if absent. */
export function replaceMessage(data: ThreadData | undefined, message: MessageDTO): ThreadData | undefined {
  if (!data) return data;
  let changed = false;
  const pages = data.pages.map((page) => {
    if (!page.data.some((m) => m.id === message.id)) return page;
    changed = true;
    return { ...page, data: page.data.map((m) => (m.id === message.id ? message : m)) };
  });
  return changed ? { ...data, pages } : data;
}

/**
 * Adds a just-sent message to the newest page of the cached thread, unless it is already there
 * (the `message:new` refetch may have brought it first). MOB-07: a confirmed send shows up at once
 * instead of waiting for the refetch.
 */
export function appendMessage(data: ThreadData | undefined, message: MessageDTO): ThreadData | undefined {
  if (!data || data.pages.length === 0) return data;
  if (data.pages.some((page) => page.data.some((m) => m.id === message.id))) return data;
  const [newest, ...older] = data.pages;
  if (!newest) return data;
  return {
    ...data,
    pages: [{ ...newest, data: [...newest.data, message], total: newest.total + 1 }, ...older],
  };
}

/**
 * What each inbox event refreshes (MOB-06 D5), the same rule for the web and the mobile app.
 *
 * - `message:new` / `conversation:updated`: the list, that thread, and the web's contact card and
 *   overview strip (the summary turns "outdated", a tag applied elsewhere shows up).
 * - `conversation:assigned`: the list (the toast lives in each app's notifications).
 * - `conversations:reassigned` (AUTH-03): one event for possibly hundreds of conversations, so the
 *   whole list and every overview are invalidated instead of patching row by row.
 * - `message:updated` (HU-OMNI-06): written into the cache instead of invalidating, so a burst of
 *   ten photos does not refetch the whole thread ten times.
 *
 * Invalidating only refetches active queries, so events of conversations nobody has open are cheap.
 */
export function applyInboxEvent(queryClient: QueryClient, event: InboxRealtimeEvent): void {
  switch (event.type) {
    case 'message:new':
    case 'conversation:updated': {
      const id = event.payload.conversationId;
      void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.thread(id) });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.contactHistory(id) });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.overview(id) });
      return;
    }
    case 'conversation:assigned':
      void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
      return;
    case 'conversations:reassigned':
      void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.overviewRoot });
      return;
    case 'message:updated':
      queryClient.setQueryData<ThreadData>(inboxKeys.thread(event.payload.conversationId), (prev) =>
        replaceMessage(prev, event.payload.message),
      );
      return;
  }
}
