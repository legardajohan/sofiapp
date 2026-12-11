import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { signOut } from '@/session/session-actions';

// ADR 0027 D7 / apps/mobile/CLAUDE.md §4: the ONLY access message. No links, no reasons, never the
// server text. A company that is not enabled, a deactivated user and a revoked session look the same.
export const ACCESS_UNAVAILABLE_TITLE = 'Tu acceso no está disponible.';
export const ACCESS_UNAVAILABLE_BODY = 'Contacta al administrador de tu empresa.';

export function AccessUnavailableScreen(): ReactElement {
  const [leaving, setLeaving] = useState(false);

  async function onSignOut(): Promise<void> {
    setLeaving(true);
    await signOut();
  }

  return (
    <Screen className="justify-between py-10">
      <View className="flex-1 justify-center gap-3">
        <Text accessibilityRole="header" className="text-2xl font-semibold">
          {ACCESS_UNAVAILABLE_TITLE}
        </Text>
        <Text className="text-lg text-muted-foreground">{ACCESS_UNAVAILABLE_BODY}</Text>
      </View>
      <Button variant="outline" size="lg" disabled={leaving} onPress={() => void onSignOut()}>
        <Text>Cerrar sesión</Text>
      </Button>
    </Screen>
  );
}
