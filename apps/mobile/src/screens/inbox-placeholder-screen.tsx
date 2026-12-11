import { Link } from 'expo-router';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { useSessionStore } from '@/session/session.store';

/** Landing screen after the login (MOB-05 D8). MOB-06 replaces it with the real inbox. */
export function InboxPlaceholderScreen(): ReactElement {
  const firstName = useSessionStore((s) => s.user?.nombre.split(' ')[0] ?? '');

  return (
    <Screen>
      <View className="min-h-14 flex-row items-center justify-between">
        <Text accessibilityRole="header" className="text-2xl font-semibold">
          Bandeja
        </Text>
        <Link href="/settings" asChild>
          <Button variant="ghost" accessibilityLabel="Abrir ajustes">
            <Text>Ajustes</Text>
          </Button>
        </Link>
      </View>
      <View className="flex-1 justify-center gap-2">
        <Text className="text-xl font-semibold">{firstName ? `Hola, ${firstName}` : 'Hola'}</Text>
        <Text className="text-lg text-muted-foreground">
          Tu bandeja llega pronto. Aquí vas a atender las conversaciones de WhatsApp de tu empresa.
        </Text>
      </View>
    </Screen>
  );
}
