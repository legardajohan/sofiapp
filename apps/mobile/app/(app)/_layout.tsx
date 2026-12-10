import { Stack } from 'expo-router';
import type { ReactElement } from 'react';
import { useSessionStore } from '@/session/session.store';

/** Until the AI disclosure is accepted, it is the only reachable screen (MOB-05 D4). */
export default function AppLayout(): ReactElement {
  const status = useSessionStore((s) => s.status);
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === 'needs-ai-consent'}>
        <Stack.Screen name="ai-consent" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signed-in'}>
        <Stack.Screen name="index" />
        <Stack.Screen name="settings" options={{ headerShown: true, title: 'Ajustes', headerBackTitle: 'Bandeja' }} />
      </Stack.Protected>
    </Stack>
  );
}
