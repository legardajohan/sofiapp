import { formatShortTime, HANDOFF_REASON_LABEL } from '@sofiapp/core';
import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { ArrowRightLeft } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

type Handoff = NonNullable<ConversationDTO['handoff']>;

/**
 * Sofi handed this conversation over (HU-IA-03, MOB-11 D8). Neutral tokens, not `destructive`: a
 * handoff is the system working, not an error. The admin's own condition is named when it fired it.
 */
export function HandoffNotice({ handoff }: { handoff: Handoff }): ReactElement {
  const colors = useThemeColors();
  const reason = handoff.condicion?.nombre ?? HANDOFF_REASON_LABEL[handoff.motivo];
  return (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-start gap-2 border-t border-border bg-muted/40 px-4 py-2.5"
    >
      <ArrowRightLeft size={16} color={colors.secondaryForeground} style={{ marginTop: 2 }} />
      <View className="flex-1 gap-0.5">
        <Text className="text-sm text-secondary-foreground">
          Sofi te pasó esta conversación · {reason.toLowerCase()} · {formatShortTime(handoff.at)}
        </Text>
        <Text className="text-xs text-muted-foreground">No responde hasta que reactives a Sofi.</Text>
      </View>
    </View>
  );
}
