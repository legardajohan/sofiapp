import type { NewNoteBody } from '@sofiapp/shared/contacts';
import { isForbidden } from '@sofiapp/api-client';
import { NotebookPen } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { contactsHooks } from '../hooks';
import { Section } from '../section';
import { EMPTY_DRAFT, NoteEditor, type NoteDraft } from './note-editor';
import { NoteItem } from './note-item';

/** What a new note sends: the schedule only when it is pending and was chosen (as the web). */
export function newNoteBody(draft: NoteDraft): NewNoteBody {
  return {
    texto: draft.text.trim(),
    pendiente: draft.pending,
    ...(draft.pending && draft.day ? { programadoDia: draft.day } : {}),
    ...(draft.pending && draft.time ? { programadoHora: draft.time } : {}),
    ...(draft.pending && draft.lead > 0 ? { avisoAntesMin: draft.lead } : {}),
  };
}

/**
 * The contact's notes, which can also be pending items (MOB-12 D10). Without permission the card
 * does not exist: it is not an error, these notes are just not for this user.
 */
export function NotesCard({
  contactId,
  allowed,
  disabled = false,
}: {
  contactId: string;
  allowed: boolean;
  /** Saving is off (offline, from the lead detail): the editor keeps the draft. */
  disabled?: boolean;
}): ReactElement | null {
  const colors = useThemeColors();
  const notes = contactsHooks.useNotes(contactId, allowed);
  const create = contactsHooks.useCreateNote(contactId);
  // A new `key` remounts the editor clean after a saved note (pending off again, as on the web).
  const [editorKey, setEditorKey] = useState(0);

  if (!allowed || isForbidden(notes.error)) return null;
  const list = notes.data?.data ?? [];

  return (
    <Section
      icon={<NotebookPen size={18} color={colors.primary} />}
      title="Notas"
      trailing={notes.data && notes.data.total > 0 ? <Text className="text-xs text-muted-foreground">{notes.data.total}</Text> : null}
    >
      <NoteEditor
        key={editorKey}
        initial={EMPTY_DRAFT}
        submitLabel="Guardar nota"
        submitting={create.isPending}
        disabled={disabled}
        onSubmit={(draft) =>
          create.mutate(newNoteBody(draft), {
            onSuccess: () => setEditorKey((k) => k + 1),
            onError: (error) => showActionError('No se pudo guardar la nota', error),
          })
        }
      />
      {notes.isLoading ? (
        <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando notas" />
      ) : notes.isError ? (
        <Text className="text-sm text-muted-foreground">No se pudieron cargar las notas.</Text>
      ) : list.length === 0 ? (
        <Text className="text-sm text-muted-foreground">Todavía no hay notas sobre este contacto.</Text>
      ) : (
        <View className="gap-3">
          {list.map((note) => (
            <NoteItem key={note.id} contactId={contactId} note={note} />
          ))}
        </View>
      )}
    </Section>
  );
}
