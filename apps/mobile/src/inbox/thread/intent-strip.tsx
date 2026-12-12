import type { AiTrafficLightDTO } from '@sofiapp/shared/inbox';
import { formatShortTime } from '@sofiapp/core';
import { Gauge } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '../actions/use-action-feedback';
import { actionsHooks } from '../hooks';
import { TagChip } from '../tag-chip';

/**
 * The purchase intent Sofi detected, under the thread header (HU-IA-05, MOB-11 D7). Same rules as
 * the web's `IntentStrip`: ambient, one line, and **nothing** without a classification or when its
 * tag was deleted — an empty state here would be a row of noise in every new conversation. The
 * confidence is not painted as a percentage: it does not tell the advisor what to do differently.
 */
export function IntentStrip({
  conversationId,
  trafficLight,
}: {
  conversationId: string;
  trafficLight: AiTrafficLightDTO | null;
}): ReactElement | null {
  const colors = useThemeColors();
  const apply = actionsHooks.useApplyTrafficLight();
  if (!trafficLight?.tag) return null;
  const { tag, motivo, pendiente, at } = trafficLight;

  return (
    <View
      accessibilityLabel={`Intención de compra detectada por Sofi: ${tag.nombre}. ${motivo}`}
      className="min-h-11 flex-row items-center gap-2 border-b border-border bg-muted/40 px-4 py-1.5"
    >
      <Gauge size={14} color={colors.primary} />
      <TagChip tag={tag} />
      <Text numberOfLines={1} className="flex-1 text-xs text-secondary-foreground">
        {motivo}
      </Text>
      {pendiente ? (
        <Button
          variant="outline"
          className="min-h-9 px-3"
          disabled={apply.isPending}
          // Names the target tag: "Aplicar" alone does not say what will happen.
          accessibilityLabel={`Aplicar la etiqueta ${tag.nombre}`}
          hitSlop={4}
          onPress={() =>
            // The 409s here are actionable ("the tag no longer exists", "already applied"): the
            // server's message is shown as it comes.
            apply.mutate(conversationId, { onError: (error) => showActionError('No se pudo aplicar el semáforo', error) })
          }
        >
          <Text className="text-sm">{apply.isPending ? 'Aplicando…' : 'Aplicar'}</Text>
        </Button>
      ) : (
        <Text className="text-xs text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
          {formatShortTime(at)}
        </Text>
      )}
    </View>
  );
}
