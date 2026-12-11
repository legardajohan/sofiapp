import { groupByRole } from '@sofiapp/core';
import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { Check, UserMinus, UserRound, UserRoundCheck } from 'lucide-react-native';
import { type ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Sheet, SheetRow } from '@/components/sheet';
import { Text } from '@/components/ui/text';
import { useSessionStore } from '@/session/session.store';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks, inboxHooks } from '../hooks';
import { showActionError } from './use-action-feedback';

// MOB-07: assign, take, release or hand over a conversation. The people come grouped by role with the
// principal user first (AUTH-06), the same order as the web's selector.

export function AssignSheet({
  conversation,
  open,
  onClose,
}: {
  conversation: ConversationDTO;
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const colors = useThemeColors();
  const me = useSessionStore((s) => s.user?.sub ?? null);
  const users = inboxHooks.useTenantUsers();
  const assign = actionsHooks.useAssign();
  const current = conversation.asignadoA;

  function choose(asignadoA: string | null): void {
    if (asignadoA === current) {
      onClose();
      return;
    }
    assign.mutate(
      { conversationId: conversation.id, asignadoA },
      { onSuccess: onClose, onError: (error) => showActionError('No se pudo asignar la conversación', error) },
    );
  }

  const sections = groupByRole(users.data ?? []);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Asignar conversación"
      description={conversation.asignadoANombre ? `Ahora la atiende ${conversation.asignadoANombre}.` : 'Ahora no tiene a nadie asignado.'}
    >
      {assign.isPending ? (
        <ActivityIndicator className="py-2" color={colors.mutedForeground} accessibilityLabel="Asignando" />
      ) : null}
      {me && me !== current ? (
        <SheetRow icon={<UserRoundCheck size={22} color={colors.primary} />} label="Asignármela" onPress={() => choose(me)} />
      ) : null}
      {current ? (
        <SheetRow icon={<UserMinus size={22} color={colors.foreground} />} label="Dejar sin asignar" onPress={() => choose(null)} />
      ) : null}
      {users.isLoading ? (
        <ActivityIndicator className="py-6" color={colors.mutedForeground} accessibilityLabel="Cargando usuarios" />
      ) : (
        sections.map((section) => (
          <View key={section.key} className="mt-3">
            <Text className="px-2 pb-1 text-sm font-medium text-muted-foreground">{section.label}</Text>
            {section.users.map((user) => (
              <SheetRow
                key={user.id}
                icon={
                  user.id === current ? (
                    <Check size={20} color={colors.primary} />
                  ) : (
                    <UserRound size={20} color={colors.mutedForeground} />
                  )
                }
                label={user.id === me ? `${user.nombre} (tú)` : user.nombre}
                hint={user.esPrincipal ? 'Usuario principal' : undefined}
                selected={user.id === current}
                onPress={() => choose(user.id)}
              />
            ))}
          </View>
        ))
      )}
    </Sheet>
  );
}
