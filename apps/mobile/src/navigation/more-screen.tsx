import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { TabScreen } from '@/components/tab-screen';
import { Text } from '@/components/ui/text';
import { useLeadsView } from '@/leads/leads-view.store';
import { useSessionStore } from '@/session/session.store';
import { useThemeColors } from '@/theme/use-theme-colors';
import { moreEntriesFor, type MoreEntry } from './mobile-nav-config';

function EntryRow({ entry, onPress }: { entry: MoreEntry; onPress(): void }): ReactElement {
  const colors = useThemeColors();
  const Icon = entry.icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={entry.label}
      testID={`more-${entry.key}`}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-4 px-6 active:bg-accent"
    >
      <Icon size={22} color={colors.mutedForeground} />
      <Text className="flex-1 text-base">{entry.label}</Text>
      <ChevronRight size={18} color={colors.mutedForeground} />
    </Pressable>
  );
}

/** «Más» (MOB-10): every module that has no tab, filtered by company role (D3). */
export function MoreScreen(): ReactElement {
  const router = useRouter();
  const user = useSessionStore((s) => s.user);
  const entries = moreEntriesFor(user);

  return (
    <TabScreen title="Más">
      <ScrollView contentContainerClassName="pb-6">
        {entries.map((entry, index) => (
          <View key={entry.key}>
            {/* Ajustes is about the person, not the company: a wider gap sets it apart. */}
            {entry.key === 'settings' && index > 0 ? <View className="h-6" /> : null}
            {index > 0 && entry.key !== 'settings' ? <View className="ml-[62px] h-px bg-border" /> : null}
            <EntryRow
              entry={entry}
              onPress={() => {
                // «Embudo» is the Leads tab on its board view: switch tab, not a screen on top.
                if (entry.key === 'pipeline') {
                  useLeadsView.getState().setView('board');
                  router.navigate(entry.href);
                  return;
                }
                router.push(entry.href);
              }}
            />
          </View>
        ))}
      </ScrollView>
    </TabScreen>
  );
}
