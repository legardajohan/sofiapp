import { PENDING_EVENT_LABEL, pendingClientName, scheduleLabel } from '@sofiapp/core';
import type { PendingEventDTO, ScheduleSnapshotDTO } from '@sofiapp/shared/organizer';
import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { formatDateTime } from '@/contacts/format';
import { cn } from '@/lib/utils';

function scheduleOf(s: ScheduleSnapshotDTO | null): string | null {
  return s?.dia ? scheduleLabel(s.dia, s.hora) : null;
}

/** The reasons of a closing, as one sentence: predefined and custom names, then «Otros». */
function reasonsOf(event: PendingEventDTO): string | null {
  const names = event.motivos.map((m) => m.nombre);
  if (event.otroMotivo) names.push(event.otroMotivo);
  return names.length > 0 ? names.join(', ') : null;
}

/** What one event says, beyond its type: new schedule, reasons, comment and tags. */
function EventDetails({ event }: { event: PendingEventDTO }): ReactElement | null {
  const lines: { label: string; value: string }[] = [];
  const schedule = scheduleOf(event.despues);
  if (schedule && event.tipo !== 'cerrado' && event.tipo !== 'vencido') lines.push({ label: 'Para', value: schedule });
  if (event.motivo) lines.push({ label: 'Motivo', value: event.motivo });
  const reasons = reasonsOf(event);
  if (reasons) lines.push({ label: event.motivos.length + (event.otroMotivo ? 1 : 0) > 1 ? 'Motivos' : 'Motivo', value: reasons });
  if (event.comentario) lines.push({ label: 'Comentario', value: event.comentario });
  if (event.tags.length > 0) lines.push({ label: 'Etiquetas', value: event.tags.map((t) => t.nombre).join(', ') });
  if (lines.length === 0) return null;
  return (
    <View className="gap-0.5 pt-1">
      {lines.map((line) => (
        <Text key={line.label} className="text-sm">
          <Text className="text-sm text-muted-foreground">{line.label}: </Text>
          {line.value}
        </Text>
      ))}
    </View>
  );
}

interface EventRowProps {
  event: PendingEventDTO;
  /** In the activity feed each event names its contact and opens its pending task. */
  showClient?: boolean;
  onPress?(event: PendingEventDTO): void;
  last?: boolean;
}

/** One step of a pending task's history: a dot on a line, what happened, who and when. */
export function EventRow({ event, showClient = false, onPress, last = false }: EventRowProps): ReactElement {
  const who = event.actor?.nombre ?? (event.actor ? 'Usuario' : 'Sistema');
  const title = PENDING_EVENT_LABEL[event.tipo];
  const content = (
    <View className="flex-row gap-3">
      <View className="w-3 items-center" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View
          className={cn(
            'mt-1.5 h-2.5 w-2.5 rounded-full',
            event.tipo === 'vencido' ? 'bg-destructive' : event.tipo === 'cerrado' ? 'bg-success' : 'bg-primary',
          )}
        />
        {last ? null : <View className="mt-1 w-px flex-1 bg-border" />}
      </View>
      <View className="flex-1 pb-5">
        <Text className="text-base font-medium">{title}</Text>
        {showClient ? (
          <Text className="text-sm" numberOfLines={1}>
            {pendingClientName(event.cliente)}
          </Text>
        ) : null}
        <Text className="text-xs text-muted-foreground">
          {who}, {formatDateTime(event.at)}
        </Text>
        <EventDetails event={event} />
      </View>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Abre el pendiente"
      onPress={() => onPress(event)}
      className="px-6 pt-3 active:bg-accent"
    >
      {content}
    </Pressable>
  );
}

/** A pending task's whole history, oldest first (the order the API gives). */
export function HistoryTimeline({ events }: { events: PendingEventDTO[] }): ReactElement {
  if (events.length === 0) {
    return <Text className="text-sm text-muted-foreground">Aún no hay movimientos.</Text>;
  }
  return (
    <View accessibilityRole="list">
      {events.map((event, i) => (
        <EventRow key={event.id} event={event} last={i === events.length - 1} />
      ))}
    </View>
  );
}
