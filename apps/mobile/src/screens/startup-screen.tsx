import type { ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { bootstrap } from '@/session/session-actions';
import { useSessionStore } from '@/session/session.store';
import { useThemeColors } from '@/theme/use-theme-colors';

/** While the session is restored, or when it could not be (criterion 2: the session is kept). */
export function StartupScreen(): ReactElement {
  const offline = useSessionStore((s) => s.status === 'offline');
  const colors = useThemeColors();

  if (!offline) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator accessibilityLabel="Cargando" color={colors.primary} size="large" />
      </Screen>
    );
  }

  return (
    <Screen className="justify-between py-10">
      <View className="flex-1 justify-center gap-3">
        <Text accessibilityRole="header" className="text-2xl font-semibold">
          No pudimos conectar con SofiApp
        </Text>
        <Text className="text-lg text-muted-foreground">Revisa tu conexión a internet e inténtalo de nuevo.</Text>
      </View>
      <Button size="lg" onPress={() => void bootstrap()}>
        <Text>Reintentar</Text>
      </Button>
    </Screen>
  );
}
