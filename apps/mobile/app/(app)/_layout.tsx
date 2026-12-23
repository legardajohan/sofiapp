import { Stack } from 'expo-router';
import { useEffect, type ReactElement } from 'react';
import { View } from 'react-native';
import { useActivityHeartbeat } from '@/activity/use-activity-heartbeat';
import { startSendQueue } from '@/inbox/composer/send-runner';
import { Toast } from '@/components/toast';
import { ForegroundBanner } from '@/notifications/foreground-banner';
import { usePushSession } from '@/notifications/use-push-handlers';
import { ManagePendingSheets } from '@/organizer/manage-pending-sheets';
import { ReminderDock } from '@/organizer/reminder-dock';
import { useRealtime } from '@/realtime/use-realtime';
import { useSessionStore } from '@/session/session.store';

/** Screens pushed above the tabs that show the native header (title and back). */
const HEADER = { headerShown: true, headerBackTitle: 'Atrás' } as const;

/**
 * Until the AI disclosure is accepted, it is the only reachable screen (MOB-05 D4). Signed in, the
 * tabs are the first screen (MOB-10 D1) and everything else pushes above them, so the push and deep
 * link routes (`/`, `/conversations/[id]`) did not change.
 */
export default function AppLayout(): ReactElement {
  const status = useSessionStore((s) => s.status);
  const rotating = useSessionStore((s) => s.rotatingSession);
  const signedIn = status === 'signed-in';
  // MOB-06: the live inbox, only once the session is fully in (closes on logout). MOB-10 D8: paused
  // while the password change swaps the tokens, then it reconnects with the new ones.
  useRealtime(signedIn && !rotating);
  // MOB-07: queued sends leave when the network comes back.
  useEffect(() => startSendQueue(), []);
  // MOB-08: token, badge, foreground banner and the tapped push, only signed in.
  usePushSession(signedIn);
  // MOB-10 D7: active time counts in Productividad, like the web tab.
  const onTouch = useActivityHeartbeat(signedIn);

  return (
    <View style={{ flex: 1 }} onTouchStart={onTouch}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={status === 'needs-ai-consent'}>
          <Stack.Screen name="ai-consent" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="conversations/[id]" />
          {/* MOB-12: the contact card and its edit form, above the thread. */}
          <Stack.Screen name="contacts/[id]/index" options={{ ...HEADER, title: 'Ficha del contacto' }} />
          <Stack.Screen name="contacts/[id]/edit" options={{ ...HEADER, title: 'Editar datos' }} />
          {/* MOB-13: a pending task, from the Organizer, the in-app reminder or a push. */}
          <Stack.Screen name="organizer/[id]" options={{ ...HEADER, title: 'Pendiente' }} />
          <Stack.Screen name="notifications" options={{ ...HEADER, title: 'Notificaciones' }} />
          <Stack.Screen name="settings/index" options={{ ...HEADER, title: 'Ajustes' }} />
          <Stack.Screen name="settings/password" options={{ ...HEADER, title: 'Cambiar mi contraseña' }} />
          {/* Only a redirect to the Leads tab on its board (keeps the tab bar). */}
          <Stack.Screen name="pipeline" options={{ headerShown: false }} />
          {/* MOB-14: a lead, and a new one from a conversation. */}
          <Stack.Screen name="leads/[id]" options={{ ...HEADER, title: 'Lead' }} />
          <Stack.Screen name="leads/new" options={{ ...HEADER, title: 'Nuevo lead' }} />
          <Stack.Screen name="stages" options={{ ...HEADER, title: 'Etapas' }} />
          <Stack.Screen name="tags" options={{ ...HEADER, title: 'Etiquetas' }} />
          <Stack.Screen name="campaigns/index" options={{ ...HEADER, title: 'Campañas' }} />
          {/* MOB-16: one campaign, with its progress, results and controls. */}
          <Stack.Screen name="campaigns/[id]" options={{ ...HEADER, title: 'Campaña' }} />
          <Stack.Screen name="reports/index" options={{ ...HEADER, title: 'Reportes' }} />
          <Stack.Screen name="reports/advisors" options={{ ...HEADER, title: 'Productividad' }} />
          <Stack.Screen name="reports/handoff-rate" options={{ ...HEADER, title: 'Escalamiento' }} />
          <Stack.Screen name="reports/top-products" options={{ ...HEADER, title: 'Productos' }} />
          <Stack.Screen name="reports/peak-hours" options={{ ...HEADER, title: 'Horas pico' }} />
          <Stack.Screen name="users/index" options={{ ...HEADER, title: 'Usuarios' }} />
          <Stack.Screen name="users/new" options={{ ...HEADER, title: 'Nuevo usuario' }} />
          <Stack.Screen name="users/[id]/edit" options={{ ...HEADER, title: 'Editar usuario' }} />
          <Stack.Screen name="assistant-reports" options={{ ...HEADER, title: 'Reportes de respuestas' }} />
        </Stack.Protected>
      </Stack>
      {/* MOB-13 D8: the in-app reminder and the sheets it (and the Organizer) opens. */}
      {signedIn ? <ReminderDock /> : null}
      {signedIn ? <ManagePendingSheets /> : null}
      {signedIn ? <ForegroundBanner /> : null}
      {/* MOB-14 D17: confirmations such as «Lead creado», closable with the cross. */}
      {signedIn ? <Toast /> : null}
    </View>
  );
}
