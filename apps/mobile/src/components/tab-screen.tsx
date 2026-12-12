import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

interface TabScreenProps {
  title: string;
  /** Actions on the right of the title (e.g. the bell). */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * Root screen of a tab (MOB-10): top safe area and the same title row as the inbox. The tab bar owns
 * the bottom edge, so it is left out here.
 */
export function TabScreen({ title, actions, children }: TabScreenProps): ReactElement {
  const colors = useThemeColors();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="min-h-14 flex-row items-center justify-between pl-6 pr-2">
        <Text accessibilityRole="header" className="text-2xl font-semibold">
          {title}
        </Text>
        {actions}
      </View>
      {children}
    </SafeAreaView>
  );
}
