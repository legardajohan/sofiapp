import { Stack } from 'expo-router';
import { useEffect, type ReactElement } from 'react';
import { startSendQueue } from '@/inbox/composer/send-runner';
import { ForegroundBanner } from '@/notifications/foreground-banner';
import { usePushSession } from '@/notifications/use-push-handlers';
import { useRealtime } from '@/realtime/use-realtime';
import { useSessionStore } from '@/session/session.store';

/** Until the AI disclosure is accepted, it is the only reachable screen (MOB-05 D4). */
export default function AppLayout(): ReactElement {
  const status = useSessionStore((s) => s.status);
  // MOB-06: the live inbox, only once the session is fully in (closes on logout).
  useRealtime(status === 'signed-in');
  // MOB-07: queued sends leave when the network comes back.
  useEffect(() => startSendQueue(), []);
  // MOB-08: token, badge, foreground banner and the tapped push, only signed in.
  usePushSession(status === 'signed-in');
  return (
    <>
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === 'needs-ai-consent'}>
        <Stack.Screen name="ai-consent" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signed-in'}>
        <Stack.Screen name="index" />
        <Stack.Screen name="conversations/[id]" />
        <Stack.Screen name="settings" options={{ headerShown: true, title: 'Ajustes', headerBackTitle: 'Bandeja' }} />
      </Stack.Protected>
    </Stack>
    {status === 'signed-in' ? <ForegroundBanner /> : null}
    </>
  );
}
