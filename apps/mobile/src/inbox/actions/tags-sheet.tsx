import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { Check } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks, inboxHooks } from '../hooks';
import { showActionError } from './use-action-feedback';

// MOB-07: the conversation's tags, as a set (the API replaces the whole list in one call). Mounted
// only while open, so the selection starts from the conversation's tags every time.

const MAX_TAGS = 20;

export function TagsSheet({
  conversation,
  open,
  onClose,
}: {
  conversation: ConversationDTO;
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const colors = useThemeColors();
  const tags = inboxHooks.useTags();
  const setTags = actionsHooks.useSetTags();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(conversation.tags.map((t) => t.id)));

  function toggle(id: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_TAGS) next.add(id);
      return next;
    });
  }

  function save(): void {
    setTags.mutate(
      { conversationId: conversation.id, tagIds: [...selected] },
      { onSuccess: onClose, onError: (error) => showActionError('No se pudieron guardar las etiquetas', error) },
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Etiquetas"
      footer={
        <Button disabled={setTags.isPending} onPress={save}>
          <Text>{setTags.isPending ? 'Guardando…' : 'Guardar etiquetas'}</Text>
        </Button>
      }
    >
      {tags.isLoading ? (
        <ActivityIndicator className="py-6" color={colors.mutedForeground} accessibilityLabel="Cargando etiquetas" />
      ) : (tags.data ?? []).length === 0 ? (
        <Text className="py-4 text-muted-foreground">Tu empresa todavía no tiene etiquetas.</Text>
      ) : (
        (tags.data ?? []).map((tag) => {
          const on = selected.has(tag.id);
          return (
            <Pressable
              key={tag.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={tag.nombre}
              onPress={() => toggle(tag.id)}
              className="min-h-12 flex-row items-center gap-3 rounded-xl px-2 active:bg-accent"
            >
              {/* The tag's own color is data chosen by the company, not a UI token. */}
              <View className="h-3 w-3 rounded-full" style={{ backgroundColor: tag.color }} />
              <Text className="flex-1 text-base">{tag.nombre}</Text>
              <View className={on ? 'h-6 w-6 items-center justify-center rounded-md bg-primary' : 'h-6 w-6 rounded-md border border-input'}>
                {on ? <Check size={16} color={colors.primaryForeground} /> : null}
              </View>
            </Pressable>
          );
        })
      )}
    </Sheet>
  );
}
