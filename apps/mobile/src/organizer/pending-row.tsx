import { pendingClientName, scheduleLabel } from '@sofiapp/core';
import type { OrganizerItemDTO } from '@sofiapp/shared/organizer';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { StateBadge } from './state-badge';

interface PendingRowProps {
  item: OrganizerItemDTO;
  onPress(item: OrganizerItemDTO): void;
}

/** One pending task in the Organizer list: who, what, when and its state. */
export const PendingRow = memo(function PendingRow({ item, onPress }: PendingRowProps): ReactElement {
  const client = pendingClientName(item.cliente);
  const when = scheduleLabel(item.programadoDia, item.programadoHora);
  const owner = item.responsable.nombre ?? 'Sin responsable';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${client}. ${item.descripcion}. ${when}. Responsable: ${owner}`}
      accessibilityHint="Abre el pendiente"
      testID={`pending-${item.id}`}
      onPress={() => onPress(item)}
      className="min-h-[76px] gap-1 px-6 py-3 active:bg-accent"
    >
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 text-base font-semibold" numberOfLines={1}>
          {client}
        </Text>
        <StateBadge state={item.estado} />
      </View>
      <Text className="text-sm" numberOfLines={2}>
        {item.descripcion}
      </Text>
      <Text className="text-xs text-muted-foreground" numberOfLines={1}>
        {when}
        {item.vecesPospuesto > 0 ? `  ·  Pospuesto ${item.vecesPospuesto} ${item.vecesPospuesto === 1 ? 'vez' : 'veces'}` : ''}
        {`  ·  ${owner}`}
      </Text>
    </Pressable>
  );
});
