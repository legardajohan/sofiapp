import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { catalogHooks, useCanConfigure } from '@/catalog/hooks';
import { TabScreen } from '@/components/tab-screen';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { PipelineBoard } from '@/pipeline/pipeline-screen';
import { useStagePanels } from '@/stages/stage-panels';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useCanMutate } from './hooks';
import { LeadsList } from './leads-list';
import { useLeadsView, type LeadsView } from './leads-view.store';

const SEGMENTS: readonly { value: LeadsView; label: string }[] = [
  { value: 'list', label: 'Lista' },
  { value: 'board', label: 'Embudo' },
];

/**
 * «Lista | Embudo» (MOB-14 D6): the same leads, seen two ways. No animation: it is tapped often.
 * The selected segment is marked with background and border, never a toggled `shadow-*`: a shadow
 * class switched on at runtime makes NativeWind rebuild the Pressable, which crashes in dev.
 */
function Segmented({ value, onChange }: { value: LeadsView; onChange(v: LeadsView): void }): ReactElement {
  return (
    <View accessibilityRole="tablist" className="mx-6 mb-2 flex-row rounded-lg bg-muted p-1">
      {SEGMENTS.map((segment) => {
        const selected = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            testID={`leads-view-${segment.value}`}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(segment.value)}
            className={cn(
              'min-h-10 flex-1 items-center justify-center rounded-md border',
              selected ? 'border-border bg-background' : 'border-transparent',
            )}
          >
            <Text className={cn('text-sm font-semibold', selected ? 'text-foreground' : 'text-muted-foreground')}>
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The Leads tab (MOB-14): list and board. The header's + follows the view: on the list it creates a
 * lead, on the board a stage (MOB-15), for the roles that may configure the funnel; those roles
 * also edit, archive and delete the stage in front from the board.
 */
export function LeadsTab(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const canMutate = useCanMutate();
  const view = useLeadsView((s) => s.view);
  const setView = useLeadsView((s) => s.setView);
  const canConfigure = useCanConfigure();
  const onBoard = view === 'board';
  // Create, edit and delete stages from the board, with the same sheets as Más › Etapas.
  const stages = catalogHooks.useStagesWithUsage(canConfigure && onBoard);
  const panels = useStagePanels(stages.data ?? []);
  const openStage = useCallback(
    (key: string) => {
      const stage = stages.data?.find((s) => s.key === key);
      if (stage) panels.openActions(stage);
    },
    [stages.data, panels],
  );

  return (
    <TabScreen
      title="Leads"
      actions={
        onBoard ? (
          canConfigure ? (
            <Pressable
              testID="new-stage"
              accessibilityRole="button"
              accessibilityLabel="Nueva etapa"
              accessibilityHint={canMutate ? 'Se agrega al final del embudo' : 'Sin conexión'}
              accessibilityState={{ disabled: !canMutate }}
              disabled={!canMutate}
              onPress={panels.openCreate}
              className={cn('h-11 w-11 items-center justify-center rounded-full active:bg-accent', !canMutate && 'opacity-40')}
            >
              <Plus size={24} color={colors.foreground} />
            </Pressable>
          ) : null
        ) : (
          <Pressable
            testID="new-lead"
            accessibilityRole="button"
            accessibilityLabel="Nuevo lead"
            accessibilityHint={canMutate ? 'Elige la conversación de la que nace' : 'Sin conexión'}
            accessibilityState={{ disabled: !canMutate }}
            disabled={!canMutate}
            onPress={() => router.push('/leads/new')}
            className={cn('h-11 w-11 items-center justify-center rounded-full active:bg-accent', !canMutate && 'opacity-40')}
          >
            <Plus size={24} color={colors.foreground} />
          </Pressable>
        )
      }
    >
      <Segmented value={view} onChange={setView} />
      {onBoard ? <PipelineBoard onStageOptions={canConfigure && stages.data ? openStage : undefined} /> : <LeadsList />}
      {onBoard ? panels.sheets : null}
    </TabScreen>
  );
}
