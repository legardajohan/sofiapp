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
  StageDTO,
  TemplatePage,
  TemplateSendBody,
} from '@sofiapp/shared/inbox';
import type { HttpTransport, MultipartBody } from './transport.js';

/**
 * A file to upload: a browser `Blob`/`File`, or React Native's `{ uri, name, type }` descriptor.
 * Both go into `FormData` as they are.
 */
export type UploadFile = { readonly size: number; readonly type: string } | { uri: string; name: string; type: string };

/** Uploading 16 MB over a mobile network takes minutes, not seconds (HU-OMNI-06). */
export const UPLOAD_TIMEOUT_MS = 120_000;

export interface SendOptions {
  /** `Idempotency-Key` (MOB-07, ADR 0027 D11): the same key on a retry never sends twice. */
  idempotencyKey?: string;
  onUploadProgress?: (percent: number) => void;
}

export interface TemplateSendResult {
  id: string;
  status: string;
}

export interface ConversationActionsApi {
  sendText(conversationId: string, texto: string, options?: SendOptions): Promise<MessageDTO>;
  sendMedia(conversationId: string, file: UploadFile, caption: string, options?: SendOptions): Promise<MessageDTO>;
  /** Voice note; the API transcodes it and measures its length (`durationSeconds` is a hint). */
  sendAudio(conversationId: string, file: UploadFile, durationSeconds: number, options?: SendOptions): Promise<MessageDTO>;
  /** The only way to write with the 24 h window closed (HT-WA-04). */
  sendTemplate(body: TemplateSendBody, options?: SendOptions): Promise<TemplateSendResult>;
  /** `asignadoA: null` leaves it unassigned. */
  assign(conversationId: string, asignadoA: string | null): Promise<ConversationDTO>;
  /** Replaces the whole set of tags. */
  setTags(conversationId: string, tagIds: string[]): Promise<ConversationDTO>;
  listApprovedTemplates(): Promise<ApprovedTemplateDTO[]>;
  /** Active stages of the tenant's catalog, in order. */
  listStages(): Promise<StageDTO[]>;
  getLead(leadId: string): Promise<LeadSummaryDTO>;
  createLead(body: CreateLeadBody): Promise<LeadSummaryDTO>;
  updateLeadStage(leadId: string, estado: string): Promise<LeadSummaryDTO>;
  /** Reports an AI message as offensive or incorrect (MOB-07, Google Play). */
  reportMessage(messageId: string, body: MessageReportBody): Promise<MessageReportDTO>;
  getAudioConfig(): Promise<AudioConfigDTO>;
  /** Turns Sofi (the AI) on or off for one conversation; turning it on closes the handoff (MOB-11). */
  setAiEnabled(conversationId: string, habilitada: boolean): Promise<ConversationDTO>;
  /** Header, tags, summary, AI classification and permissions; not the thread (HU-IA-04). */
  getOverview(conversationId: string): Promise<ConversationOverviewDTO>;
  /** Applies the traffic light the AI suggested; no body, the target is the stored one (HU-IA-05). */
  applyTrafficLight(conversationId: string): Promise<ConversationOverviewDTO>;
  /** Asks the API to download a failed media file again (HU-OMNI-06); the result comes by socket. */
  retryMedia(messageId: string): Promise<void>;
}

function idempotencyHeaders(options: SendOptions | undefined): Record<string, string> | undefined {
  return options?.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : undefined;
}

function conversationPath(conversationId: string, rest = ''): string {
  return `/conversations/${encodeURIComponent(conversationId)}${rest}`;
}

/** Sends and conversation actions (MOB-07). User and tenant always come from the token (rule 2). */
export function createConversationActionsApi(transport: HttpTransport): ConversationActionsApi {
  function upload<T>(path: string, form: MultipartBody, options: SendOptions | undefined): Promise<T> {
    return transport.request<T>({
      method: 'POST',
      path,
      body: form,
      headers: idempotencyHeaders(options),
      onUploadProgress: options?.onUploadProgress,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    });
  }

  return {
    sendText: (conversationId, texto, options) =>
      transport.request<MessageDTO>({
        method: 'POST',
        path: conversationPath(conversationId, '/messages'),
        body: { texto },
        headers: idempotencyHeaders(options),
      }),

    sendMedia: (conversationId, file, caption, options) => {
      const form = new FormData();
      form.append('archivo', file);
      if (caption) form.append('texto', caption);
      return upload<MessageDTO>(conversationPath(conversationId, '/messages/media'), form, options);
    },

    sendAudio: (conversationId, file, durationSeconds, options) => {
      const form = new FormData();
      // The name is cosmetic (the API ignores it), but multer needs one to treat it as a file.
      if ('uri' in file) form.append('audio', file);
      else form.append('audio', file, 'nota-de-voz');
      form.append('duracionSegundos', String(Math.max(1, Math.round(durationSeconds))));
      return upload<MessageDTO>(conversationPath(conversationId, '/messages/audio'), form, options);
    },

    sendTemplate: (body, options) =>
      transport.request<TemplateSendResult>({
        method: 'POST',
        path: '/messages/template',
        body,
        headers: idempotencyHeaders(options),
        timeoutMs: UPLOAD_TIMEOUT_MS,
      }),

    assign: (conversationId, asignadoA) =>
      transport.request<ConversationDTO>({
        method: 'PATCH',
        path: conversationPath(conversationId, '/assign'),
        body: { asignadoA },
      }),

    setTags: (conversationId, tagIds) =>
      transport.request<ConversationDTO>({
        method: 'PATCH',
        path: conversationPath(conversationId, '/tags'),
        body: { tagIds },
      }),

    listApprovedTemplates: async () => {
      const page = await transport.request<TemplatePage>({
        method: 'GET',
        path: '/templates?status=APPROVED&limit=100',
      });
      // Only what can be sent: document and video headers still cannot be attached.
      return page.data.filter((t) => !t.obsoleta && ['NINGUNA', 'TEXT', 'IMAGE'].includes(t.cabecera));
    },

    listStages: async () => {
      const stages = await transport.request<StageDTO[]>({ method: 'GET', path: '/estados' });
      return stages.filter((s) => s.activo).sort((a, b) => a.orden - b.orden);
    },

    getLead: (leadId) =>
      transport.request<LeadSummaryDTO>({ method: 'GET', path: `/leads/${encodeURIComponent(leadId)}` }),

    createLead: (body) => transport.request<LeadSummaryDTO>({ method: 'POST', path: '/leads', body }),

    updateLeadStage: (leadId, estado) =>
      transport.request<LeadSummaryDTO>({
        method: 'PATCH',
        path: `/leads/${encodeURIComponent(leadId)}/stage`,
        body: { estado },
      }),

    reportMessage: (messageId, body) =>
      transport.request<MessageReportDTO>({
        method: 'POST',
        path: `/messages/${encodeURIComponent(messageId)}/report`,
        body,
      }),

    getAudioConfig: () =>
      transport.request<AudioConfigDTO>({ method: 'GET', path: '/conversations/config/audio' }),

    setAiEnabled: (conversationId, habilitada) =>
      transport.request<ConversationDTO>({
        method: 'PATCH',
        path: conversationPath(conversationId, '/ia'),
        body: { habilitada },
      }),

    getOverview: (conversationId) =>
      transport.request<ConversationOverviewDTO>({ method: 'GET', path: conversationPath(conversationId, '/overview') }),

    applyTrafficLight: (conversationId) =>
      transport.request<ConversationOverviewDTO>({ method: 'POST', path: conversationPath(conversationId, '/semaforo') }),

    retryMedia: async (messageId) => {
      await transport.request<unknown>({ method: 'POST', path: `/media/${encodeURIComponent(messageId)}/reintentar` });
    },
  };
}
