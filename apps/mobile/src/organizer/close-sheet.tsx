import { isAlreadyHandled } from '@sofiapp/api-client';
import type { CloseReasonKey, ManageablePending } from '@sofiapp/shared/organizer';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showPendingError } from './feedback';
import { CheckRow, FormGroup, MAX_TAGS, PendingSummary, REASON_MAX, REASON_MIN, TagPicker, toggleIn } from './form-parts';
import { organizerHooks } from './hooks';

const COMMENT_MAX = 1000;
const CUSTOM_REASON_MAX = 80;

/**
 * Close a pending task with its reasons (MOB-13 D6, the web's `CerrarPendienteDialog`): built-in and
 * company reasons, «Otros motivos» with its text, a comment and tags. At least one reason. Mounted
 * only while open, so every opening starts clean.
 */
export function CloseSheet({ pending, onClose }: { pending: ManageablePending; onClose(): void }): ReactElement {
  const colors = useThemeColors();
  const reasons = organizerHooks.useCloseReasons(true);
  const createReason = organizerHooks.useCreateCloseReason();
  const close = organizerHooks.useClose();
  const [keys, setKeys] = useState<ReadonlySet<string>>(new Set());
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [other, setOther] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [newReason, setNewReason] = useState('');
  const [tags, setTags] = useState<ReadonlySet<string>>(new Set());

  const otherText = other?.trim() ?? '';
  const otherInvalid = other !== null && otherText.length < REASON_MIN;
  const hasReason = keys.size + ids.size > 0 || (other !== null && !otherInvalid);
  const canSubmit = hasReason && !otherInvalid && !close.isPending;

  function addReason(): void {
    const nombre = newReason.trim();
    if (nombre.length < REASON_MIN) return;
    createReason.mutate(nombre, {
      onSuccess: (created) => {
        setIds((prev) => new Set(prev).add(created.id));
        setNewReason('');
      },
      onError: (error) => showPendingError('No se pudo crear el motivo', error),
    });
  }

  function submit(): void {
    close.mutate(
      {
        id: pending.id,
        clienteId: pending.clienteId,
        body: {
          motivoKeys: [...keys] as CloseReasonKey[],
          motivoIds: [...ids],
          ...(other !== null ? { otro: { texto: otherText } } : {}),
          ...(comment.trim() ? { comentario: comment.trim() } : {}),
          tagIds: [...tags],
          version: pending.version,
        },
      },
      {
        onSuccess: onClose,
        onError: (error) => {
          showPendingError('No se pudo cerrar el pendiente', error);
          // Already handled elsewhere: nothing left to do here.
          if (isAlreadyHandled(error)) onClose();
        },
      },
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Cerrar pendiente"
      footer={
        <View className="gap-1">
          {!hasReason ? (
            <Text className="text-center text-xs text-muted-foreground">Elige al menos un motivo de cierre.</Text>
          ) : null}
          <Button testID="close-submit" disabled={!canSubmit} onPress={submit}>
            <Text>{close.isPending ? 'Cerrando…' : 'Cerrar pendiente'}</Text>
          </Button>
        </View>
      }
    >
      <View className="gap-6 pt-1">
        <PendingSummary pending={pending} />

        <FormGroup title="Motivo del cierre" hint="Puedes elegir varios.">
          {reasons.isPending ? (
            <ActivityIndicator className="py-4" color={colors.mutedForeground} accessibilityLabel="Cargando motivos" />
          ) : (
            <View>
              {(reasons.data?.predefinidos ?? []).map((r) => (
                <CheckRow
                  key={r.key}
                  label={r.nombre}
                  checked={keys.has(r.key)}
                  testID={`reason-${r.key}`}
                  onPress={() => setKeys((prev) => toggleIn(prev, r.key))}
                />
              ))}
              {(reasons.data?.personalizados ?? []).map((r) => (
                <CheckRow key={r.id} label={r.nombre} checked={ids.has(r.id)} onPress={() => setIds((prev) => toggleIn(prev, r.id))} />
              ))}
              <CheckRow
                label="Otros motivos"
                checked={other !== null}
                testID="reason-other"
                onPress={() => setOther((prev) => (prev === null ? '' : null))}
              />
              {other !== null ? (
                <View className="gap-1 px-2 pb-2">
                  <Input
                    value={other}
                    onChangeText={setOther}
                    placeholder="Cuéntanos el motivo"
                    accessibilityLabel="Otro motivo"
                    maxLength={REASON_MAX}
                    invalid={otherInvalid && other.length > 0}
                    testID="reason-other-text"
                  />
                  {otherInvalid ? <Text className="text-xs text-muted-foreground">Escribe al menos 3 caracteres.</Text> : null}
                </View>
              ) : null}
            </View>
          )}
        </FormGroup>

        <FormGroup title="Nuevo motivo para tu empresa" hint="Queda disponible para todo el equipo.">
          <View className="flex-row gap-2">
            <Input
              className="flex-1"
              value={newReason}
              onChangeText={setNewReason}
              placeholder="Ej.: Agendó una visita"
              accessibilityLabel="Nuevo motivo"
              maxLength={CUSTOM_REASON_MAX}
              returnKeyType="done"
              onSubmitEditing={addReason}
            />
            <Button
              variant="outline"
              disabled={newReason.trim().length < REASON_MIN || createReason.isPending}
              onPress={addReason}
            >
              <Text>{createReason.isPending ? 'Agregando…' : 'Agregar'}</Text>
            </Button>
          </View>
        </FormGroup>

        <FormGroup title="Comentario" hint="Opcional.">
          <Input
            value={comment}
            onChangeText={setComment}
            placeholder="Algo que el equipo deba saber"
            accessibilityLabel="Comentario"
            multiline
            textAlignVertical="top"
            maxLength={COMMENT_MAX}
            className="min-h-20 py-2.5"
          />
        </FormGroup>

        <TagPicker selected={tags} onToggle={(id) => setTags((prev) => toggleIn(prev, id, MAX_TAGS))} />
      </View>
    </Sheet>
  );
}
