import {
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
  CreateLeadBody,
  LeadSummaryDTO,
  MessageDTO,
  MessageReportBody,
  MessageReportDTO,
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
  };
}
