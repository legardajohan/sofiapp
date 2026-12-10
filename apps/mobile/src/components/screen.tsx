import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

interface ScreenProps {
  children: ReactNode;
  className?: string;
  /** Screens under a navigation header leave the top edge to it. */
  edges?: Edge[];
}

/** Safe-area frame shared by every screen: token background, 24 pt side margins. */
export function Screen({ children, className, edges = ['top', 'bottom'] }: ScreenProps): ReactElement {
  const colors = useThemeColors();
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: colors.background }}>
      <View className={cn('flex-1 px-6', className)}>{children}</View>
    </SafeAreaView>
  );
}
