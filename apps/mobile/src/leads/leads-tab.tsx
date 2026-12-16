import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { TabScreen } from '@/components/tab-screen';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { PipelineBoard } from '@/pipeline/pipeline-screen';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useCanMutate } from './hooks';
import { LeadsList } from './leads-list';

type View_ = 'list' | 'board';

const SEGMENTS: readonly { value: View_; label: string }[] = [
  { value: 'list', label: 'Lista' },
  { value: 'board', label: 'Embudo' },
];

/** «Lista | Embudo» (MOB-14 D6): the same leads, seen two ways. No animation: it is tapped often. */
function Segmented({ value, onChange }: { value: View_; onChange(v: View_): void }): ReactElement {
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
            className={cn('min-h-10 flex-1 items-center justify-center rounded-md', selected && 'bg-background shadow-sm')}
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

/** The Leads tab (MOB-14): list and board, and «Nuevo lead» in the header. */
export function LeadsTab(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const canMutate = useCanMutate();
  const [view, setView] = useState<View_>('list');

  return (
    <TabScreen
      title="Leads"
      actions={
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
      }
    >
      <Segmented value={view} onChange={setView} />
      {view === 'list' ? <LeadsList /> : <PipelineBoard />}
    </TabScreen>
  );
}
