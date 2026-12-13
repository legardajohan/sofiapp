import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type {
  ConfirmExtractionResultDTO,
  ContactCardDTO,
  ContactFieldDTO,
  ContactHistoryDTO,
  ContactOptionsByType,
  ContactPatchBody,
  ExtractedDataDTO,
  ExtractedField,
  NewNoteBody,
  NoteChangesBody,
  NoteDTO,
} from '@sofiapp/shared/contacts';
import type { Paginated, SummaryDTO } from '@sofiapp/shared/inbox';
import type { ContactsApi } from './contacts.api.js';
import { contactKeys } from './contacts.keys.js';
import { isApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';

/** Catalogs change when an admin edits them (those mutations invalidate), not per card opened. */
const CATALOG_STALE_MS = 5 * 60 * 1000;

/** A 403 on the notes is not a failure to show: the user lacks the role, and the card hides. */
export function isForbidden(error: unknown): boolean {
  return isApiError(error) && error.status === 403;
}

/**
 * After saving the card: the cached history gets the saved contact at once (the change shows without
 * waiting), and the inbox list and the thread's overview refresh, since both paint the name.
 */
export function onContactSaved(queryClient: QueryClient, contactId: string, contact: ContactCardDTO | null): void {
  if (contact) {
    queryClient.setQueriesData<ContactHistoryDTO>({ queryKey: contactKeys.history(contactId) }, (prev) =>
      prev ? { ...prev, contacto: contact } : prev,
    );
  }
  void queryClient.invalidateQueries({ queryKey: contactKeys.history(contactId) });
  void queryClient.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
  void queryClient.invalidateQueries({ queryKey: inboxKeys.overview(contactId) });
}

/**
 * A note changes the card and, if it is or was pending, the pipeline column and the Organizer. All
 * of them are invalidated always: knowing whether it «was pending» would mean reading the old cache.
 */
export function onNotesChanged(queryClient: QueryClient, contactId: string): void {
  void queryClient.invalidateQueries({ queryKey: contactKeys.notes(contactId) });
  void queryClient.invalidateQueries({ queryKey: contactKeys.pending });
  void queryClient.invalidateQueries({ queryKey: contactKeys.organizer });
}

export interface UpdateNoteVariables {
  noteId: string;
  changes: NoteChangesBody;
}

export interface ContactsHooks {
  /** `limit` = messages per page; the mobile card only needs the total (`limit: 1`). */
  useContactHistory(contactId: string | null, options?: { limit?: number }): UseQueryResult<ContactHistoryDTO>;
  useUpdateContact(contactId: string): UseMutationResult<ContactCardDTO, unknown, ContactPatchBody>;
  useExtractContactData(contactId: string): UseMutationResult<ExtractedDataDTO, unknown, void>;
  useConfirmExtraction(contactId: string): UseMutationResult<ConfirmExtractionResultDTO, unknown, ExtractedField[]>;
  useGenerateSummary(contactId: string): UseMutationResult<SummaryDTO, unknown, void>;
  /** Without retries on a 403: retrying a role rejection only delays hiding the card. */
  useNotes(contactId: string | null, enabled?: boolean): UseQueryResult<Paginated<NoteDTO>>;
  useCreateNote(contactId: string): UseMutationResult<NoteDTO, unknown, NewNoteBody>;
  useUpdateNote(contactId: string): UseMutationResult<NoteDTO, unknown, UpdateNoteVariables>;
  useDeleteNote(contactId: string): UseMutationResult<void, unknown, string>;
  useContactOptions(): UseQueryResult<ContactOptionsByType>;
  useContactFields(includeArchived?: boolean): UseQueryResult<ContactFieldDTO[]>;
}

/**
 * Contact card hooks over a given API (MOB-12), built once per app. They never show toasts: each app
 * decides how to tell the user (the web with `sonner`, mobile with its action feedback).
 */
export function createContactsHooks(api: ContactsApi): ContactsHooks {
  return {
    useContactHistory(contactId, options = {}) {
      const { limit } = options;
      return useQuery({
        queryKey: limit === undefined ? contactKeys.history(contactId ?? '') : [...contactKeys.history(contactId ?? ''), { limit }],
        queryFn: () => api.getHistory(contactId as string, { limit }),
        enabled: !!contactId,
      });
    },
    useUpdateContact(contactId) {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (body: ContactPatchBody) => api.update(contactId, body),
        onSuccess: (contact) => onContactSaved(queryClient, contactId, contact),
      });
    },
    useExtractContactData(contactId) {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: () => api.extract(contactId),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: contactKeys.history(contactId) }),
      });
    },
    useConfirmExtraction(contactId) {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (campos: ExtractedField[]) => api.confirmExtraction(contactId, campos),
        onSuccess: (result) => onContactSaved(queryClient, contactId, result.contacto),
      });
    },
    useGenerateSummary(contactId) {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: () => api.generateSummary(contactId),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: contactKeys.history(contactId) }),
      });
    },
    useNotes(contactId, enabled = true) {
      return useQuery({
        queryKey: contactKeys.notes(contactId ?? ''),
        queryFn: () => api.listNotes(contactId as string),
        enabled: !!contactId && enabled,
        retry: (failures, error) => !isForbidden(error) && failures < 1,
      });
    },
    useCreateNote(contactId) {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (body: NewNoteBody) => api.createNote(contactId, body),
        onSuccess: () => onNotesChanged(queryClient, contactId),
      });
    },
    useUpdateNote(contactId) {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: ({ noteId, changes }: UpdateNoteVariables) => api.updateNote(contactId, noteId, changes),
        onSuccess: () => onNotesChanged(queryClient, contactId),
      });
    },
    useDeleteNote(contactId) {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (noteId: string) => api.deleteNote(contactId, noteId),
        onSuccess: () => onNotesChanged(queryClient, contactId),
      });
    },
    useContactOptions() {
      return useQuery({ queryKey: contactKeys.options, queryFn: () => api.getOptions(), staleTime: CATALOG_STALE_MS });
    },
    useContactFields(includeArchived = false) {
      return useQuery({
        queryKey: contactKeys.fields(includeArchived),
        queryFn: () => api.getFields(includeArchived),
        staleTime: CATALOG_STALE_MS,
      });
    },
  };
}
