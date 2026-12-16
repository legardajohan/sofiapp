import type { ReminderLeadMinutes } from '@sofiapp/shared/contacts';
import { useState, type ReactElement } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { PendingSchedule } from './pending-schedule';

export const NOTE_MAX_LENGTH = 2000;

export interface NoteDraft {
  text: string;
  pending: boolean;
  day: string | null;
  time: string | null;
  lead: ReminderLeadMinutes;
}

export const EMPTY_DRAFT: NoteDraft = { text: '', pending: false, day: null, time: null, lead: 0 };

interface NoteEditorProps {
  initial: NoteDraft;
  submitLabel: string;
  submitting: boolean;
  onSubmit: (draft: NoteDraft) => void;
  onCancel?: () => void;
  /** Editing an existing note: the pending switch lives in its menu, not here (as on the web). */
  allowPendingToggle?: boolean;
  /** Whether the draft differs from what is saved; without it, «Guardar» stays off. */
  isDirty?: (draft: NoteDraft) => boolean;
  /** Typing is allowed but saving is not (offline, MOB-14 D15): the draft waits for the network. */
  disabled?: boolean;
}

/** Text of a note and, when it is pending, its schedule (MOB-12 D10). */
export function NoteEditor({
  initial,
  submitLabel,
  submitting,
  onSubmit,
  onCancel,
  allowPendingToggle = true,
  isDirty,
  disabled = false,
}: NoteEditorProps): ReactElement {
  const colors = useThemeColors();
  const [draft, setDraft] = useState<NoteDraft>(initial);
  const set = (patch: Partial<NoteDraft>): void => setDraft((d) => ({ ...d, ...patch }));
  const canSubmit =
    draft.text.trim().length > 0 && !submitting && !disabled && (isDirty ? isDirty(draft) : true);

  return (
    <View className="gap-3">
      <TextInput
        accessibilityLabel="Texto de la nota"
        value={draft.text}
        onChangeText={(text) => set({ text })}
        placeholder="Escribe una nota para el equipo"
        placeholderTextColor={colors.mutedForeground}
        multiline
        maxLength={NOTE_MAX_LENGTH}
        editable={!submitting}
        textAlignVertical="top"
        className={cn('min-h-24 rounded-md border border-input bg-background px-3 py-2.5 text-base text-foreground')}
      />
      {allowPendingToggle ? (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: draft.pending, disabled: submitting }}
          accessibilityLabel="Marcar como pendiente"
          disabled={submitting}
          onPress={() => set({ pending: !draft.pending })}
          className="min-h-11 flex-row items-center justify-between gap-3"
        >
          <Text className="flex-1 text-sm">Marcar como pendiente</Text>
          <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Switch checked={draft.pending} onCheckedChange={() => undefined} />
          </View>
        </Pressable>
      ) : null}
      {draft.pending ? (
        <PendingSchedule
          day={draft.day}
          time={draft.time}
          lead={draft.lead}
          onDayChange={(day) => set({ day })}
          onTimeChange={(time) => set({ time })}
          onLeadChange={(lead) => set({ lead })}
          disabled={submitting}
        />
      ) : null}
      <View className="flex-row gap-2">
        {onCancel ? (
          <Button variant="outline" className="flex-1" disabled={submitting} onPress={onCancel}>
            <Text>Cancelar</Text>
          </Button>
        ) : null}
        <Button
          className="flex-1"
          disabled={!canSubmit}
          // The draft stays until the API confirms: the parent remounts the editor (new `key`) on
          // success, so a failed save never loses what was typed.
          onPress={() => onSubmit(draft)}
        >
          <Text>{submitting ? 'Guardando…' : submitLabel}</Text>
        </Button>
      </View>
    </View>
  );
}
