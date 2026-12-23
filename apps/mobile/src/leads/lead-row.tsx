import { formatRelativeTime } from '@sofiapp/core';
import type { StageDTO } from '@sofiapp/shared/inbox';
import type { LeadListItemDTO } from '@sofiapp/shared/leads';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { StageDot, TrafficLightBadge } from './lead-ui';

/** What a screen reader says for a row: everything the eye reads, in one sentence. */
export function leadRowLabel(lead: LeadListItemDTO, stage: StageDTO | undefined): string {
  const parts = [lead.nombre, `etapa ${stage?.label ?? lead.estado}`];
  if (lead.semaforo) parts.push(`semáforo ${lead.semaforo.label}`);
  if (lead.responsable?.nombre) parts.push(`responsable ${lead.responsable.nombre}`);
  return parts.join(', ');
}

/**
 * A lead in the list (MOB-14 D7): name and stage first, then phone and owner. The last activity
 * sits on the right, where the eye checks "is this one moving?".
 */
export const LeadRow = memo(function LeadRow({
  lead,
  stage,
  onPress,
}: {
  lead: LeadListItemDTO;
  stage: StageDTO | undefined;
  onPress(lead: LeadListItemDTO): void;
}): ReactElement {
  const activity = lead.ultimoMensajeAt ?? lead.createdAt;
  return (
    <Pressable
      testID={`lead-${lead.id}`}
      accessibilityRole="button"
      accessibilityLabel={leadRowLabel(lead, stage)}
      accessibilityHint="Abre el detalle del lead"
      onPress={() => onPress(lead)}
      className="min-h-[72px] flex-row items-center gap-3 px-6 py-3 active:bg-accent"
    >
      <View className="flex-1 gap-1">
        <View className="flex-row items-center gap-2">
          <Text className="flex-shrink text-base font-semibold" numberOfLines={1}>
            {lead.nombre}
          </Text>
          <TrafficLightBadge trafficLight={lead.semaforo} />
        </View>
        <View className="flex-row items-center gap-1.5">
          <StageDot color={stage?.color} size={8} />
          <Text className="text-sm text-foreground" numberOfLines={1}>
            {stage?.label ?? lead.estado}
          </Text>
          <Text className="text-sm text-muted-foreground" numberOfLines={1}>
            {' '}
            {lead.telefono}
          </Text>
        </View>
        {lead.responsable?.nombre ? (
          <Text className="text-sm text-muted-foreground" numberOfLines={1}>
            {lead.responsable.nombre}
          </Text>
        ) : null}
      </View>
      <Text className="self-start pt-0.5 text-xs text-muted-foreground">{formatRelativeTime(activity)}</Text>
    </Pressable>
  );
});
