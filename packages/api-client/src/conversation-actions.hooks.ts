import {
  type InfiniteData,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type {
  ApprovedTemplateDTO,
  AudioConfigDTO,
  ConversationDTO,
  ConversationOverviewDTO,
  CreateLeadBody,
  LeadSummaryDTO,
  MessageDTO,
  MessageReportBody,
  MessageReportDTO,
  Paginated,
  StageDTO,
} from '@sofiapp/shared/inbox';
import type { ConversationActionsApi } from './conversation-actions.api.js';
import { inboxKeys } from './inbox.keys.js';
import { appendMessage, type ThreadData } from './inbox.realtime.js';

/** Templates, stages and the audio limit change rarely. */
const CATALOG_STALE_MS = 5 * 60 * 1000;

/**
 * After a confirmed send: the message joins the cached thread at once, and the list reorders. The
 * contact card and the overview refresh too, as the web did after a send.
 */
export function onMessageSent(queryClient: QueryClient, conversationId: string, message: MessageDTO | null): void {
  if (message) {
    queryClient.setQueryData<ThreadData>(inboxKeys.thread(conversationId), (prev) => appendMessage(prev, message));
  }
  void queryClient.invalidateQueries({ queryKey: inboxKeys.thread(conversationId) });
  void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
}

/** After an action that changes the conversation's header (assignee, tags, stage). */
function invalidateConversation(queryClient: QueryClient, conversationId: string): void {
  void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
  void queryClient.invalidateQueries({ queryKey: inboxKeys.overview(conversationId) });
}

export interface AssignVariables {
  conversationId: string;
  asignadoA: string | null;
}

export interface SetTagsVariables {
  conversationId: string;
  tagIds: string[];
}

export interface StageVariables {
  conversationId: string;
  leadId: string;
  estado: string;
}

export interface CreateLeadVariables extends CreateLeadBody {
  /** The new lead is reported back so the caller can pick its stage right away. */
  conversationId: string;
}

export interface ReportVariables extends MessageReportBody {
  messageId: string;
}

export interface SetAiEnabledVariables {
  conversationId: string;
  habilitada: boolean;
}

/** What `useSetAiEnabled` saved before writing, to put back if the API says no. */
export interface ConversationSnapshot {
  entries: Array<[QueryKey, unknown]>;
}

type ConversationPages = InfiniteData<Paginated<ConversationDTO>>;

function isConversationPages(data: unknown): data is ConversationPages {
  return typeof data === 'object' && data !== null && Array.isArray((data as Partial<ConversationPages>).pages);
}

function isOverview(data: unknown): data is ConversationOverviewDTO {
  return typeof data === 'object' && data !== null && 'conversation' in data && 'permisos' in data;
}

/**
 * Writes `patch` into every cached copy of one conversation (the overview and each inbox list) and
 * returns what was there, so an optimistic change can be undone (MOB-11 D4).
 */
export function patchCachedConversation(
  queryClient: QueryClient,
  conversationId: string,
  patch: (conversation: ConversationDTO) => ConversationDTO,
): ConversationSnapshot {
  const entries: Array<[QueryKey, unknown]> = [
    ...queryClient.getQueriesData({ queryKey: inboxKeys.conversationsRoot }),
    ...queryClient.getQueriesData({ queryKey: inboxKeys.overview(conversationId) }),
  ];
  for (const [key, data] of entries) {
    if (isConversationPages(data)) {
      if (!data.pages.some((page) => page.data.some((c) => c.id === conversationId))) continue;
      queryClient.setQueryData<ConversationPages>(key, {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          data: page.data.map((c) => (c.id === conversationId ? patch(c) : c)),
        })),
      });
    } else if (isOverview(data)) {
      queryClient.setQueryData<ConversationOverviewDTO>(key, { ...data, conversation: patch(data.conversation) });
    }
  }
  return { entries };
}

export function restoreSnapshot(queryClient: QueryClient, snapshot: ConversationSnapshot | undefined): void {
  for (const [key, data] of snapshot?.entries ?? []) queryClient.setQueryData(key, data);
}

/** Turning Sofi on closes the handoff, as the API does (HU-IA-03); turning it off does not mark one. */
export function withAiEnabled(conversation: ConversationDTO, habilitada: boolean): ConversationDTO {
  return { ...conversation, iaHabilitada: habilitada, ...(habilitada ? { handoff: null } : {}) };
}

export interface ConversationActionsHooks {
  useAssign(): UseMutationResult<ConversationDTO, unknown, AssignVariables>;
  useSetTags(): UseMutationResult<ConversationDTO, unknown, SetTagsVariables>;
  useApprovedTemplates(enabled?: boolean): UseQueryResult<ApprovedTemplateDTO[]>;
  useStages(enabled?: boolean): UseQueryResult<StageDTO[]>;
  useLead(leadId: string | null): UseQueryResult<LeadSummaryDTO>;
  useCreateLead(): UseMutationResult<LeadSummaryDTO, unknown, CreateLeadVariables>;
  useUpdateLeadStage(): UseMutationResult<LeadSummaryDTO, unknown, StageVariables>;
  useReportMessage(): UseMutationResult<MessageReportDTO, unknown, ReportVariables>;
  useAudioConfig(): UseQueryResult<AudioConfigDTO>;
  /** MOB-11. Same key the web's overview strip uses, so `conversation:updated` refreshes it. */
  useOverview(conversationId: string): UseQueryResult<ConversationOverviewDTO>;
  /** MOB-11 D4: optimistic, rolled back if the API rejects it. */
  useSetAiEnabled(): UseMutationResult<ConversationDTO, unknown, SetAiEnabledVariables, ConversationSnapshot>;
  useApplyTrafficLight(): UseMutationResult<ConversationOverviewDTO, unknown, string>;
  /** Variables: the message id. Does not refetch the thread: `message:updated` brings the result. */
  useRetryMedia(): UseMutationResult<void, unknown, string>;
}

/** Conversation actions over a given API (MOB-07), built once per app like the inbox hooks. */
export function createConversationActionsHooks(api: ConversationActionsApi): ConversationActionsHooks {
  return {
    useAssign() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ conversationId, asignadoA }: AssignVariables) => api.assign(conversationId, asignadoA),
        onSuccess: (_data, { conversationId }) => invalidateConversation(queryClient, conversationId),
      });
    },
    useSetTags() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ conversationId, tagIds }: SetTagsVariables) => api.setTags(conversationId, tagIds),
        onSuccess: (_data, { conversationId }) => invalidateConversation(queryClient, conversationId),
      });
    },
    useApprovedTemplates(enabled = true) {
      return useQuery({
        queryKey: inboxKeys.sendableTemplates,
        queryFn: () => api.listApprovedTemplates(),
        staleTime: CATALOG_STALE_MS,
        enabled,
      });
    },
    useStages(enabled = true) {
      return useQuery({
        queryKey: inboxKeys.activeStages,
        queryFn: () => api.listStages(),
        staleTime: CATALOG_STALE_MS,
        enabled,
      });
    },
    useLead(leadId) {
      return useQuery({
        queryKey: inboxKeys.lead(leadId ?? ''),
        queryFn: () => api.getLead(leadId ?? ''),
        enabled: leadId !== null,
      });
    },
    useCreateLead() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ conversationId: _conversationId, ...body }: CreateLeadVariables) => api.createLead(body),
        onSuccess: (lead, { conversationId }) => {
          queryClient.setQueryData(inboxKeys.lead(lead.id), lead);
          void queryClient.invalidateQueries({ queryKey: inboxKeys.leadsRoot });
          invalidateConversation(queryClient, conversationId);
        },
      });
    },
    useUpdateLeadStage() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ leadId, estado }: StageVariables) => api.updateLeadStage(leadId, estado),
        onSuccess: (lead, { conversationId }) => {
          queryClient.setQueryData(inboxKeys.lead(lead.id), lead);
          void queryClient.invalidateQueries({ queryKey: inboxKeys.leadsRoot });
          invalidateConversation(queryClient, conversationId);
        },
      });
    },
    useReportMessage() {
      return useMutation({
        mutationFn: ({ messageId, ...body }: ReportVariables) => api.reportMessage(messageId, body),
      });
    },
    useAudioConfig() {
      return useQuery({ queryKey: inboxKeys.audioConfig, queryFn: () => api.getAudioConfig(), staleTime: CATALOG_STALE_MS });
    },
    useOverview(conversationId) {
      return useQuery({
        queryKey: inboxKeys.overview(conversationId),
        queryFn: () => api.getOverview(conversationId),
        enabled: conversationId !== '',
      });
    },
    useSetAiEnabled() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ conversationId, habilitada }: SetAiEnabledVariables) => api.setAiEnabled(conversationId, habilitada),
        onMutate: async ({ conversationId, habilitada }) => {
          // A refetch already on its way would land after this write and put the old value back.
          await queryClient.cancelQueries({ queryKey: inboxKeys.conversationsRoot });
          await queryClient.cancelQueries({ queryKey: inboxKeys.overview(conversationId) });
          return patchCachedConversation(queryClient, conversationId, (c) => withAiEnabled(c, habilitada));
        },
        onError: (_error, _variables, snapshot) => restoreSnapshot(queryClient, snapshot),
        onSettled: (_data, _error, { conversationId }) => invalidateConversation(queryClient, conversationId),
      });
    },
    useApplyTrafficLight() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (conversationId: string) => api.applyTrafficLight(conversationId),
        onSuccess: (overview, conversationId) => {
          // The answer is the recalculated overview: the strip turns "applied" without a round trip.
          queryClient.setQueryData(inboxKeys.overview(conversationId), overview);
          void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
        },
      });
    },
    useRetryMedia() {
      return useMutation({ mutationFn: (messageId: string) => api.retryMedia(messageId) });
    },
  };
}
