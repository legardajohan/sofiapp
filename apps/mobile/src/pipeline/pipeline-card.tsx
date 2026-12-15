import type { LeadListItemDTO } from '@sofiapp/shared/leads';
import { ArrowRightLeft } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { TrafficLightBadge } from '@/leads/lead-ui';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

/**
 * A card of the board (MOB-14 D10): tap opens the lead, «Mover a…» (button or long press) changes
 * its stage. The move button stays visible: a long press alone is not discoverable.
 */
export const PipelineCard = memo(function PipelineCard({
  lead,
  canMove,
  onOpen,
  onMove,
}: {
  lead: LeadListItemDTO;
  canMove: boolean;
  onOpen(lead: LeadListItemDTO): void;
  onMove(lead: LeadListItemDTO): void;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <View className="mx-4 flex-row items-stretch overflow-hidden rounded-xl border border-border bg-card">
      <Pressable
        testID={`card-${lead.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${lead.nombre}${lead.semaforo ? `, semáforo ${lead.semaforo.label}` : ''}`}
        accessibilityHint="Abre el detalle del lead"
        onPress={() => onOpen(lead)}
        onLongPress={canMove ? () => onMove(lead) : undefined}
        className="flex-1 gap-1.5 px-4 py-3 active:bg-accent"
      >
        <Text className="text-base font-semibold" numberOfLines={1}>
          {lead.nombre}
        </Text>
        <Text className="text-sm text-muted-foreground" numberOfLines={1}>
          {lead.responsable?.nombre ? `${lead.telefono}  ${lead.responsable.nombre}` : lead.telefono}
        </Text>
        <TrafficLightBadge trafficLight={lead.semaforo} className="self-start" />
      </Pressable>
      <Pressable
        testID={`move-${lead.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Mover a «${lead.nombre}» a otra etapa`}
        accessibilityState={{ disabled: !canMove }}
        disabled={!canMove}
        onPress={() => onMove(lead)}
        className={cn('w-14 items-center justify-center border-l border-border active:bg-accent', !canMove && 'opacity-40')}
      >
        <ArrowRightLeft size={20} color={colors.foreground} />
      </Pressable>
    </View>
  );
});
