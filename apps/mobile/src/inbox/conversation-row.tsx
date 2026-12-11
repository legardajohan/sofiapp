import { formatShortTime } from '@sofiapp/core';
import type { ConversationDTO, TagDTO } from '@sofiapp/shared/inbox';
import { ArrowRightLeft, Sparkles } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

/** Tags shown inline; the rest collapse into "+N" so the row keeps one line of chips. */
const VISIBLE_TAGS = 2;

/** Two letters of the name, or the last two digits of the phone. */
export function initials(name: string | null, phone: string): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return phone.slice(-2);
  return words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/** Everything the row says, in one sentence for the screen reader. */
export function rowAccessibilityLabel(c: ConversationDTO): string {
  const parts = [c.nombre ?? c.telefono];
  if (c.noLeidos > 0) parts.push(c.noLeidos === 1 ? '1 mensaje sin leer' : `${c.noLeidos} mensajes sin leer`);
  parts.push(c.preview ?? 'Sin mensajes');
  if (c.ultimoMensajeAt) parts.push(formatShortTime(c.ultimoMensajeAt));
  parts.push(c.asignadoANombre ? `Asignada a ${c.asignadoANombre}` : 'Sin asignar');
  if (c.handoff) parts.push('Transferida por Sofi');
  else if (c.iaHabilitada) parts.push('Sofi activa');
  if (c.tags.length > 0) parts.push(`Etiquetas: ${c.tags.map((t) => t.nombre).join(', ')}`);
  return parts.join('. ');
}

function TagChip({ tag }: { tag: TagDTO }): ReactElement {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-muted px-2 py-0.5">
      {/* The tag color is data chosen by the administrator, not a design token. */}
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />
      <Text className="text-xs text-muted-foreground" numberOfLines={1}>
        {tag.nombre}
      </Text>
    </View>
  );
}

interface ConversationRowProps {
  conversation: ConversationDTO;
  onPress(id: string): void;
}

/** One inbox row (MOB-06 criterion 1). Memoized: the list re-renders on every live event. */
export const ConversationRow = memo(function ConversationRow({
  conversation: c,
  onPress,
}: ConversationRowProps): ReactElement {
  const colors = useThemeColors();
  const unread = c.noLeidos > 0;
  const extraTags = c.tags.length - VISIBLE_TAGS;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rowAccessibilityLabel(c)}
      accessibilityHint="Abre la conversación"
      testID="conversation-row"
      onPress={() => onPress(c.id)}
      className="min-h-[72px] flex-row gap-3 px-6 py-3 active:bg-accent"
    >
      <View className="h-11 w-11 items-center justify-center rounded-full bg-muted">
        <Text className="text-sm font-medium text-muted-foreground">{initials(c.nombre, c.telefono)}</Text>
      </View>

      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-1.5">
          <Text numberOfLines={1} className={cn('shrink', unread ? 'font-semibold' : 'font-medium')}>
            {c.nombre ?? c.telefono}
          </Text>
          {/* Mutually exclusive: the handoff turns `iaHabilitada` off. */}
          {c.handoff ? (
            <ArrowRightLeft size={14} color={colors.secondaryForeground} />
          ) : c.iaHabilitada ? (
            <Sparkles size={14} color={colors.primary} />
          ) : null}
          <Text className={cn('ml-auto pl-2 text-xs', unread ? 'font-semibold text-primary' : 'text-muted-foreground')}>
            {c.ultimoMensajeAt ? formatShortTime(c.ultimoMensajeAt) : ''}
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            className={cn('flex-1 text-sm', unread ? 'text-foreground' : 'text-muted-foreground')}
          >
            {c.preview ?? 'Sin mensajes'}
          </Text>
          {unread ? (
            <View className="h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5">
              <Text className="text-xs font-semibold text-primary-foreground">
                {c.noLeidos > 99 ? '99+' : c.noLeidos}
              </Text>
            </View>
          ) : null}
        </View>

        <View className="flex-row flex-wrap items-center gap-1.5 pt-1">
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {c.asignadoANombre ?? 'Sin asignar'}
          </Text>
          {c.tags.slice(0, VISIBLE_TAGS).map((tag) => (
            <TagChip key={tag.id} tag={tag} />
          ))}
          {extraTags > 0 ? <Text className="text-xs text-muted-foreground">+{extraTags}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
});
