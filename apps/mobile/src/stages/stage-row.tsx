import type { ManagedStageDTO } from '@sofiapp/shared/catalog';
import { ChevronDown, ChevronUp, MoreHorizontal } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { StageDot } from '@/leads/lead-ui';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

function leadsLabel(leads: number | undefined): string | null {
  if (leads === undefined) return null;
  if (leads === 0) return 'Sin leads';
  return leads === 1 ? '1 lead' : `${leads} leads`;
}

/** One arrow button: 44 pt, the stage's name in its label, dimmed at the ends of the funnel. */
function MoveButton({
  direction,
  label,
  disabled,
  onPress,
  testID,
}: {
  direction: 'up' | 'down';
  label: string;
  disabled: boolean;
  onPress(): void;
  testID: string;
}): ReactElement {
  const colors = useThemeColors();
  const Icon = direction === 'up' ? ChevronUp : ChevronDown;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${direction === 'up' ? 'Subir' : 'Bajar'} ${label}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn('h-11 w-11 items-center justify-center rounded-full active:bg-accent', disabled && 'opacity-30')}
    >
      <Icon size={22} color={colors.foreground} />
    </Pressable>
  );
}

/**
 * A stage of the funnel (MOB-15 D4): its color, name, leads and whether it is archived, with «Subir»
 * and «Bajar» on the right. Tapping the row opens its actions. Archived stages are dimmed and do not
 * move: their place is not on the board.
 */
export const StageRow = memo(function StageRow({
  stage,
  canMoveUp,
  canMoveDown,
  disabled,
  onMoveUp,
  onMoveDown,
  onOpenActions,
}: {
  stage: ManagedStageDTO;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** Offline or a reorder in flight. */
  disabled: boolean;
  onMoveUp(stage: ManagedStageDTO): void;
  onMoveDown(stage: ManagedStageDTO): void;
  onOpenActions(stage: ManagedStageDTO): void;
}): ReactElement {
  const colors = useThemeColors();
  const count = leadsLabel(stage.leads);
  const meta = [stage.activo ? null : 'Archivada', count].filter(Boolean).join(', ');
  return (
    <View testID={`stage-${stage.key}`} className="min-h-16 flex-row items-center gap-1 border-b border-border pl-4 pr-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={meta ? `${stage.label}, ${meta}` : stage.label}
        accessibilityHint="Abre las acciones de la etapa"
        onPress={() => onOpenActions(stage)}
        className="flex-1 flex-row items-center gap-3 self-stretch py-3 active:opacity-70"
      >
        <View className={stage.activo ? undefined : 'opacity-40'}>
          <StageDot color={stage.color} size={12} />
        </View>
        <View className="flex-1">
          <Text numberOfLines={1} className={cn('text-base font-medium', !stage.activo && 'text-muted-foreground')}>
            {stage.label}
          </Text>
          {meta ? <Text className="text-sm tabular-nums text-muted-foreground">{meta}</Text> : null}
        </View>
        <MoreHorizontal size={18} color={colors.mutedForeground} />
      </Pressable>
      {stage.activo ? (
        <View className="flex-row">
          <MoveButton
            testID={`stage-up-${stage.key}`}
            direction="up"
            label={stage.label}
            disabled={disabled || !canMoveUp}
            onPress={() => onMoveUp(stage)}
          />
          <MoveButton
            testID={`stage-down-${stage.key}`}
            direction="down"
            label={stage.label}
            disabled={disabled || !canMoveDown}
            onPress={() => onMoveDown(stage)}
          />
        </View>
      ) : null}
    </View>
  );
});
