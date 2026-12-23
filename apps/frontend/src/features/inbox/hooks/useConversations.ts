import { useMemo } from 'react';
import { loadedConversations, type ConversationsData } from '@sofiapp/api-client';
import { inboxHooks } from '@/api/inbox-client';
import type { ConversationDTO, InboxFiltros, Paginated } from '../types.js';

export interface ConversationsQuery {
  /** The loaded conversations, flattened into the `Paginated` shape the inbox page reads. */
  data: Paginated<ConversationDTO> | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

/** Flattens the loaded pages; the meta comes from the last page fetched. */
function flatten(data: ConversationsData | undefined): Paginated<ConversationDTO> | undefined {
  const last = data?.pages.at(-1);
  return last ? { ...last, data: loadedConversations(data) } : undefined;
}

/**
 * The inbox list (MOB-06: the shared hook from `@sofiapp/api-client`, same as the mobile app). The
 * web still shows only the first page, as before; the shape it returns is unchanged.
 */
export function useConversations(filtros: InboxFiltros): ConversationsQuery {
  const query = inboxHooks.useConversations(filtros);
  const data = useMemo(() => flatten(query.data), [query.data]);
  return {
    data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
