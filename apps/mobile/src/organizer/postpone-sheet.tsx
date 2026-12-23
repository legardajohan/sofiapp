import { isAlreadyHandled } from '@sofiapp/api-client';
import { localInstant, tomorrow } from '@sofiapp/core';
import type { ManageablePending } from '@sofiapp/shared/organizer';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { DayField, TimeField } from './date-field';
import { showPendingError } from './feedback';
import { FormGroup, MAX_TAGS, PendingSummary, REASON_MAX, REASON_MIN, TagPicker, toggleIn } from './form-parts';
import { organizerHooks } from './hooks';

const DEFAULT_TIME = '09:00';

/**
 * Move a pending task to another day and time (MOB-13 D6, the web's `PosponerPendienteDialog`). By
 * default, tomorrow at the same time. The reason is required and stays in its history; the reminder
 * (and its push) moves with it. Mounted only while open.
 */
export function PostponeSheet({ pending, onClose }: { pending: ManageablePending; onClose(): void }): ReactElement {
  const postpone = organizerHooks.usePostpone();
  const [day, setDay] = useState(() => tomorrow());
  const [time, setTime] = useState(pending.programadoHora ?? DEFAULT_TIME);
  const [reason, setReason] = useState('');
  const [tags, setTags] = useState<ReadonlySet<string>>(new Set());
  // Taken when the sheet opens (it mounts per opening); the API has the last word.
  const [openedAt] = useState(() => Date.now());

  const inPast = localInstant(day, time).getTime() <= openedAt;
  const reasonOk = reason.trim().length >= REASON_MIN;
  const canSubmit = !inPast && reasonOk && !postpone.isPending;

  function submit(): void {
    postpone.mutate(
      {
        id: pending.id,
        clienteId: pending.clienteId,
        body: { motivo: reason.trim(), nuevoDia: day, nuevaHora: time, tagIds: [...tags], version: pending.version },
      },
      {
        onSuccess: onClose,
        onError: (error) => {
          showPendingError('No se pudo posponer el pendiente', error);
          if (isAlreadyHandled(error)) onClose();
        },
      },
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Posponer pendiente"
      footer={
        <Button testID="postpone-submit" disabled={!canSubmit} onPress={submit}>
          <Text>{postpone.isPending ? 'Posponiendo…' : 'Posponer'}</Text>
        </Button>
      }
    >
      <View className="gap-6 pt-1">
        <PendingSummary pending={pending} />

        <FormGroup title="Nueva fecha y hora">
          <View className="flex-row gap-2">
            <DayField label="Nueva fecha" value={day} testID="postpone-day" onChange={setDay} />
            <TimeField label="Nueva hora" value={time} testID="postpone-time" onChange={setTime} />
          </View>
          {inPast ? (
            <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
              Elige una fecha y hora posteriores a la actual.
            </Text>
          ) : null}
        </FormGroup>

        <FormGroup title="Motivo" hint="Queda en el historial del pendiente.">
          <Input
            value={reason}
            onChangeText={setReason}
            placeholder="Ej.: El cliente pidió que lo llamemos mañana"
            accessibilityLabel="Motivo para posponer"
            multiline
            textAlignVertical="top"
            maxLength={REASON_MAX}
            className="min-h-20 py-2.5"
            testID="postpone-reason"
          />
          {reason.length > 0 && !reasonOk ? (
            <Text className="text-xs text-muted-foreground">Escribe al menos 3 caracteres.</Text>
          ) : null}
        </FormGroup>

        <TagPicker selected={tags} onToggle={(id) => setTags((prev) => toggleIn(prev, id, MAX_TAGS))} />
      </View>
    </Sheet>
  );
}
