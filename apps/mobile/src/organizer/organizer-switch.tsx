import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { showPendingError } from './feedback';
import { organizerHooks } from './hooks';

/**
 * «Recordatorios» on or off (MOB-13 D7), the same per-user switch as the web. Optimistic: it answers
 * at once and goes back if the API refuses. Off: no in-app reminders and no reminder pushes; the
 * list still shows.
 */
export function OrganizerSwitch(): ReactElement {
  const preference = organizerHooks.usePreference(true);
  const save = organizerHooks.useSetPreference();
  const on = preference.data?.activo ?? true;

  function toggle(): void {
    save.mutate(!on, { onError: (error) => showPendingError('No se pudo guardar la preferencia', error) });
  }

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Recordatorios de pendientes"
      accessibilityHint={on ? 'Al apagarlos no recibirás avisos de vencimiento' : 'Al encenderlos recibirás avisos de vencimiento'}
      accessibilityState={{ checked: on, disabled: preference.isPending }}
      testID="organizer-switch"
      disabled={preference.isPending}
      onPress={toggle}
      className="min-h-12 flex-row items-center gap-3 px-6"
    >
      <View className="flex-1">
        <Text className="text-sm font-medium">Recordatorios</Text>
        <Text className="text-xs text-muted-foreground">
          {on ? 'Te avisamos cuando vence un pendiente.' : 'Apagados: no recibirás avisos.'}
        </Text>
      </View>
      {/* Decorative: the row is the accessible control and takes the touch. */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch checked={on} onCheckedChange={() => undefined} disabled={preference.isPending} />
      </View>
    </Pressable>
  );
}
