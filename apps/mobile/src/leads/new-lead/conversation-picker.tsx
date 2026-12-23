import { FlashList } from '@shopify/flash-list';
import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { Check } from 'lucide-react-native';
import { useCallback, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { Text } from '@/components/ui/text';
import { inboxHooks } from '@/inbox/hooks';
import { useThemeColors } from '@/theme/use-theme-colors';
import { SearchField } from '../search-field';

function PickerRow({ conversation: c, onPick }: { conversation: ConversationDTO; onPick(c: ConversationDTO): void }): ReactElement {
  const colors = useThemeColors();
  const isLead = c.leadId !== null;
  const name = c.nombre ?? c.telefono;
  return (
    <Pressable
      testID={`pick-${c.id}`}
      accessibilityRole="button"
      accessibilityLabel={isLead ? `${name}, ya es lead` : name}
      accessibilityState={{ disabled: isLead }}
      disabled={isLead}
      onPress={() => onPick(c)}
      className="min-h-16 flex-row items-center gap-3 px-6 py-3 active:bg-accent"
    >
      <View className="flex-1">
        <Text className={isLead ? 'text-base text-muted-foreground' : 'text-base font-medium'} numberOfLines={1}>
          {name}
        </Text>
        {c.nombre ? <Text className="text-sm text-muted-foreground">{c.telefono}</Text> : null}
      </View>
      {isLead ? (
        <View className="flex-row items-center gap-1">
          <Check size={16} color={colors.mutedForeground} />
          <Text className="text-sm text-muted-foreground">Ya es lead</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Step 1 of «Nuevo lead» (MOB-14 D9): a lead is born from a conversation, so the user picks one,
 * searching by name or phone. Those that already are a lead show it and cannot be picked.
 */
export function ConversationPicker({ onPick }: { onPick(conversation: ConversationDTO): void }): ReactElement {
  const colors = useThemeColors();
  const [q, setQ] = useState<string | undefined>(undefined);
  const query = inboxHooks.useConversations({ filtro: 'todos', q });
  const conversations = query.data?.pages.flatMap((p) => p.data) ?? [];
  const search = useCallback((text: string | undefined) => setQ(text), []);

  let body: ReactElement;
  if (query.isPending) {
    body = <SkeletonRows label="Cargando conversaciones" />;
  } else if (query.isError && conversations.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar las conversaciones"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else if (conversations.length === 0) {
    body = q ? (
      <StateMessage title="Ninguna conversación coincide" description="Prueba con otro nombre o teléfono." />
    ) : (
      <StateMessage title="Aún no hay conversaciones" description="Los leads nacen de una conversación de WhatsApp." />
    );
  } else {
    body = (
      <FlashList
        testID="conversation-picker"
        data={conversations}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <PickerRow conversation={item} onPick={onPick} />}
        ItemSeparatorComponent={() => <View className="ml-6 h-px bg-border" />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          query.isFetchingNextPage ? <ActivityIndicator className="py-4" color={colors.mutedForeground} /> : null
        }
      />
    );
  }

  return (
    <View className="flex-1">
      <View className="gap-2 px-6 pb-2 pt-3">
        <Text className="text-sm text-muted-foreground">Elige la conversación de la que nace el lead.</Text>
        <View className="flex-row">
          <SearchField value={q} onSearch={search} placeholder="Buscar por nombre o teléfono" testID="picker-search" />
        </View>
      </View>
      <View className="flex-1">{body}</View>
    </View>
  );
}
