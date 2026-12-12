import type {
  ConfirmExtractionResultDTO,
  ContactCardDTO,
  ContactFieldDTO,
  ContactHistoryDTO,
  ContactHistoryQuery,
  ContactOptionsByType,
  ContactPatchBody,
  ExtractedDataDTO,
  ExtractedField,
  NewNoteBody,
  NoteChangesBody,
  NoteDTO,
} from '@sofiapp/shared/contacts';
import type { Paginated, SummaryDTO } from '@sofiapp/shared/inbox';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

/**
 * The two AI calls are synchronous and wait for the model (7–26 s measured). Above the backend's
 * `LLM_TIMEOUT_MS` (45 s) on purpose: the backend must be the one to cut, because it turns the
 * failure into a message; a client timeout would leave the request alive on the server.
 */
export const AI_REQUEST_TIMEOUT_MS = 60_000;

/** Notes per page, as the web asks. */
export const NOTES_PAGE_SIZE = 20;

export interface ContactsApiOptions {
  /** IANA zone of the device. Notes send it so the backend knows which day «today» is (HU-PDF-01 A1). */
  timeZone?: () => string;
}

/** Contact card, AI extraction and summary, catalogs and notes (MOB-12). The tenant never travels. */
export interface ContactsApi {
  getHistory(contactId: string, query?: ContactHistoryQuery): Promise<ContactHistoryDTO>;
  update(contactId: string, body: ContactPatchBody): Promise<ContactCardDTO>;
  extract(contactId: string): Promise<ExtractedDataDTO>;
  /** Applies the chosen fields; the values are the ones already stored by the extraction. */
  confirmExtraction(contactId: string, campos: ExtractedField[]): Promise<ConfirmExtractionResultDTO>;
  /** The conversation id is the contact id. */
  generateSummary(contactId: string): Promise<SummaryDTO>;
  listNotes(contactId: string, page?: number): Promise<Paginated<NoteDTO>>;
  createNote(contactId: string, body: NewNoteBody): Promise<NoteDTO>;
  updateNote(contactId: string, noteId: string, body: NoteChangesBody): Promise<NoteDTO>;
  deleteNote(contactId: string, noteId: string): Promise<void>;
  /** The three catalogs at once, archived options included (they resolve labels on older cards). */
  getOptions(): Promise<ContactOptionsByType>;
  /** Custom fields of the company; `includeArchived` also brings the retired ones. */
  getFields(includeArchived?: boolean): Promise<ContactFieldDTO[]>;
}

function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function createContactsApi(transport: HttpTransport, options: ContactsApiOptions = {}): ContactsApi {
  const timeZone = options.timeZone ?? deviceTimeZone;
  const contact = (id: string): string => `/clientes/${encodeURIComponent(id)}`;
  const note = (id: string, noteId: string): string => `${contact(id)}/notas/${encodeURIComponent(noteId)}`;

  return {
    getHistory: (id, query = {}) =>
      transport.request<ContactHistoryDTO>({
        method: 'GET',
        path: `${contact(id)}/history${toQueryString({ page: query.page, limit: query.limit })}`,
      }),
    update: (id, body) => transport.request<ContactCardDTO>({ method: 'PATCH', path: contact(id), body }),
    extract: (id) =>
      transport.request<ExtractedDataDTO>({
        method: 'POST',
        path: `${contact(id)}/extract`,
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      }),
    // No AI timeout: confirming does not call the model, it is a write.
    confirmExtraction: (id, campos) =>
      transport.request<ConfirmExtractionResultDTO>({
        method: 'POST',
        path: `${contact(id)}/extract/confirm`,
        body: { campos },
      }),
    generateSummary: (id) =>
      transport.request<SummaryDTO>({
        method: 'POST',
        path: `/conversations/${encodeURIComponent(id)}/summary`,
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
      }),
    listNotes: (id, page = 1) =>
      transport.request<Paginated<NoteDTO>>({
        method: 'GET',
        path: `${contact(id)}/notas${toQueryString({ page, limit: NOTES_PAGE_SIZE })}`,
      }),
    createNote: (id, body) =>
      transport.request<NoteDTO>({ method: 'POST', path: `${contact(id)}/notas`, body: { ...body, tz: timeZone() } }),
    updateNote: (id, noteId, body) =>
      transport.request<NoteDTO>({ method: 'PATCH', path: note(id, noteId), body: { ...body, tz: timeZone() } }),
    deleteNote: (id, noteId) => transport.request<void>({ method: 'DELETE', path: note(id, noteId) }),
    getOptions: () => transport.request<ContactOptionsByType>({ method: 'GET', path: '/opciones-contacto' }),
    getFields: (includeArchived = false) =>
      transport.request<ContactFieldDTO[]>({
        method: 'GET',
        path: `/campos-contacto${toQueryString({ incluirArchivados: includeArchived ? 'true' : undefined })}`,
      }),
  };
}
