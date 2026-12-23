import type { LeadListItemDTO } from '@sofiapp/shared/leads';
import { ArrowRightLeft, Trash2 } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { TrafficLightBadge } from '@/leads/lead-ui';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { LeadPendingsButton } from './lead-pendings';

/** Height of the card's action bar: every action keeps a 44pt touch target. */
const ACTIONS_HEIGHT = 48;

/**
 * A card of the board (MOB-14 D10). The top opens the lead; a long press is a shortcut to «Mover a…».
 * Below, one quiet action bar with labels, so nothing has to be guessed from an icon: «Pendientes»
 * (the open reminders of the lead's notes), «Mover» and, apart on the right, delete (it asks why and
 * confirms, so the icon stays muted instead of shouting in red on every card).
 */
export const PipelineCard = memo(function PipelineCard({
  lead,
  canMove,
  onOpen,
  onMove,
  onPendings,
  onDelete,
}: {
  lead: LeadListItemDTO;
  canMove: boolean;
  onOpen(lead: LeadListItemDTO): void;
  onMove(lead: LeadListItemDTO): void;
  onPendings(lead: LeadListItemDTO): void;
  onDelete(lead: LeadListItemDTO): void;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <View className="mx-4 overflow-hidden rounded-xl border border-border bg-card" style={{ borderCurve: 'continuous' }}>
      <Pressable
        testID={`card-${lead.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${lead.nombre}${lead.semaforo ? `, semáforo ${lead.semaforo.label}` : ''}`}
        accessibilityHint="Abre el detalle del lead"
        onPress={() => onOpen(lead)}
        onLongPress={canMove ? () => onMove(lead) : undefined}
        className="gap-1 px-4 pb-2.5 pt-3 active:bg-accent"
      >
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-base font-semibold" numberOfLines={1}>
            {lead.nombre}
          </Text>
          <TrafficLightBadge trafficLight={lead.semaforo} />
        </View>
        <Text className="text-sm text-muted-foreground" numberOfLines={1}>
          {lead.responsable?.nombre ? `${lead.telefono}  ${lead.responsable.nombre}` : lead.telefono}
        </Text>
      </Pressable>
      <View className="flex-row items-center gap-1 border-t border-border px-2" style={{ height: ACTIONS_HEIGHT }}>
        <LeadPendingsButton lead={lead} onOpen={onPendings} />
        <Pressable
          testID={`move-${lead.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Mover a «${lead.nombre}» a otra etapa`}
          accessibilityState={{ disabled: !canMove }}
          disabled={!canMove}
          onPress={() => onMove(lead)}
          className={cn('h-11 flex-row items-center gap-1.5 rounded-md px-2 active:bg-accent', !canMove && 'opacity-40')}
        >
          <ArrowRightLeft size={18} color={colors.mutedForeground} />
          <Text className="text-sm font-medium text-muted-foreground">Mover</Text>
        </Pressable>
        <View className="flex-1" />
        <Pressable
          testID={`delete-${lead.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Eliminar el lead «${lead.nombre}»`}
          accessibilityState={{ disabled: !canMove }}
          disabled={!canMove}
          onPress={() => onDelete(lead)}
          className={cn('h-11 w-11 items-center justify-center rounded-md active:bg-accent', !canMove && 'opacity-40')}
        >
          <Trash2 size={18} color={colors.mutedForeground} />
        </Pressable>
      </View>
    </View>
  );
});
