import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { Sparkles } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '../actions/use-action-feedback';
import { actionsHooks } from '../hooks';

const COPY = {
  off: {
    title: '¿Apagar a Sofi en esta conversación?',
    description: 'Sofi dejará de responderle a este contacto hasta que la reactives. Tú atiendes la conversación.',
    action: 'Apagar a Sofi',
  },
  on: {
    title: '¿Activar a Sofi en esta conversación?',
    description: 'Sofi volverá a responderle a este contacto y el traspaso se cierra.',
    action: 'Activar a Sofi',
  },
} as const;

/**
 * Sofi (the AI) on or off for this conversation, in the thread header (MOB-11 D4, D5).
 *
 * The switch never flips on the tap itself: it mirrors the cache, which only changes after the
 * confirmation (optimistically) and goes back if the API refuses. A stray tap in the header must not
 * change who answers the contact. No haptic: `expo-haptics` would need a new native build, and the
 * switch already shows the change.
 */
export function SofiToggle({ conversation }: { conversation: ConversationDTO }): ReactElement {
  const colors = useThemeColors();
  const setAi = actionsHooks.useSetAiEnabled();
  const [open, setOpen] = useState(false);
  const enabled = conversation.iaHabilitada;
  const copy = enabled ? COPY.off : COPY.on;

  function confirm(): void {
    setAi.mutate(
      { conversationId: conversation.id, habilitada: !enabled },
      { onError: (error) => showActionError(enabled ? 'No se pudo apagar a Sofi' : 'No se pudo activar a Sofi', error) },
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={enabled ? 'Sofi activa' : 'Sofi apagada'}
        accessibilityHint={enabled ? 'Apaga a Sofi en esta conversación' : 'Activa a Sofi en esta conversación'}
        accessibilityState={{ checked: enabled, disabled: setAi.isPending }}
        disabled={setAi.isPending}
        onPress={() => setOpen(true)}
        hitSlop={4}
        className="min-h-11 flex-row items-center gap-1.5 rounded-full px-2 active:bg-accent"
      >
        <Sparkles size={16} color={enabled ? colors.primary : colors.mutedForeground} />
        <Text className={enabled ? 'text-sm font-medium text-foreground' : 'text-sm font-medium text-muted-foreground'}>
          Sofi
        </Text>
        {/* Decorative: the row above is the accessible control and takes the touch. */}
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Switch checked={enabled} onCheckedChange={() => undefined} disabled={setAi.isPending} />
        </View>
      </Pressable>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onPress={confirm}>
            <Text>{copy.action}</Text>
          </AlertDialogAction>
          <AlertDialogCancel>
            <Text>Cancelar</Text>
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
