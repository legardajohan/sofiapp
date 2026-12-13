import { isOverdue, scheduleLabel } from '@sofiapp/core';
import type { NoteChangesBody, NoteDTO } from '@sofiapp/shared/contacts';
import { CircleCheck, EllipsisVertical } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Sheet, SheetRow } from '@/components/sheet';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { contactsHooks } from '../hooks';
import { formatDateTime } from '../format';
import { NoteEditor, type NoteDraft } from './note-editor';

/** The schedule badge of a pending note: when, overdue, or closed. Words, not only color. */
function PendingBadge({ note }: { note: NoteDTO }): ReactElement | null {
  const colors = useThemeColors();
  if (!note.pendiente || !note.programadoDia) return null;
  if (note.estadoPendiente === 'cerrado') {
    return (
      <View className="flex-row items-center gap-1 self-start rounded-md bg-success-subtle px-1.5 py-0.5">
        <CircleCheck size={12} color={colors.success} />
        <Text className="text-xs font-medium text-success">Pendiente cerrado</Text>
      </View>
    );
  }
  const overdue = isOverdue(note.programadoDia, note.programadoHora);
  return (
    <View className={cn('self-start rounded-md px-1.5 py-0.5', overdue ? 'bg-destructive-subtle' : 'bg-muted')}>
      <Text className={cn('text-xs font-medium', overdue ? 'text-destructive' : 'text-foreground')}>
        {overdue ? 'Vencido · ' : 'Pendiente · '}
        {scheduleLabel(note.programadoDia, note.programadoHora)}
      </Text>
    </View>
  );
}

function draftOf(note: NoteDTO): NoteDraft {
  return { text: note.texto, pending: note.pendiente, day: note.programadoDia, time: note.programadoHora, lead: note.avisoAntesMin ?? 0 };
}

/** Only what changed, with the schedule only for a pending note (as the web's `NotaItem`). */
export function noteChanges(note: NoteDTO, draft: NoteDraft): NoteChangesBody {
  const text = draft.text.trim();
  return {
    ...(text !== note.texto ? { texto: text } : {}),
    ...(note.pendiente && draft.day && draft.day !== note.programadoDia ? { programadoDia: draft.day } : {}),
    ...(note.pendiente && draft.time !== note.programadoHora ? { programadoHora: draft.time } : {}),
    ...(note.pendiente && draft.lead !== (note.avisoAntesMin ?? 0) ? { avisoAntesMin: draft.lead } : {}),
  };
}

/** A note with its actions in a menu: edit, mark or unmark as pending, delete (MOB-12 D10). */
export function NoteItem({ contactId, note }: { contactId: string; note: NoteDTO }): ReactElement {
  const colors = useThemeColors();
  const update = contactsHooks.useUpdateNote(contactId);
  const remove = contactsHooks.useDeleteNote(contactId);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const live = note.pendiente && note.estadoPendiente !== 'cerrado';

  function togglePending(): void {
    setMenu(false);
    update.mutate(
      { noteId: note.id, changes: { pendiente: !note.pendiente } },
      { onError: (error) => showActionError('No se pudo actualizar la nota', error) },
    );
  }

  function confirmDelete(): void {
    setMenu(false);
    Alert.alert('¿Eliminar esta nota?', note.pendiente ? 'También se elimina su pendiente.' : 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () =>
          remove.mutate(note.id, { onError: (error) => showActionError('No se pudo eliminar la nota', error) }),
      },
    ]);
  }

  if (editing) {
    return (
      <View className="gap-2 rounded-md border border-border p-3">
        <NoteEditor
          initial={draftOf(note)}
          submitLabel="Guardar"
          submitting={update.isPending}
          allowPendingToggle={false}
          isDirty={(draft) => Object.keys(noteChanges(note, draft)).length > 0}
          onCancel={() => setEditing(false)}
          onSubmit={(draft) =>
            update.mutate(
              { noteId: note.id, changes: noteChanges(note, draft) },
              {
                onSuccess: () => setEditing(false),
                onError: (error) => showActionError('No se pudo actualizar la nota', error),
              },
            )
          }
        />
      </View>
    );
  }

  return (
    // A primary rail marks a live pending note; the badge says it in words too.
    <View className={cn('flex-row gap-2 border-l-2 py-1 pl-3', live ? 'border-primary' : 'border-border')}>
      <View className="flex-1 gap-1.5">
        <Text className="text-sm leading-relaxed" selectable>
          {note.texto}
        </Text>
        <PendingBadge note={note} />
        <Text className="text-xs text-muted-foreground">
          {note.autor.nombre ?? 'Alguien del equipo'} · {formatDateTime(note.createdAt)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Acciones de la nota"
        onPress={() => setMenu(true)}
        className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
      >
        <EllipsisVertical size={20} color={colors.mutedForeground} />
      </Pressable>
      <Sheet open={menu} onClose={() => setMenu(false)} title="Nota">
        <SheetRow
          label="Editar"
          onPress={() => {
            setMenu(false);
            setEditing(true);
          }}
        />
        <SheetRow label={note.pendiente ? 'Quitar pendiente' : 'Marcar como pendiente'} onPress={togglePending} />
        <SheetRow label="Eliminar" destructive onPress={confirmDelete} />
      </Sheet>
    </View>
  );
}
