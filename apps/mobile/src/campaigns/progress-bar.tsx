import { campaignProgress, formatCount } from '@sofiapp/core';
import type { CampaignTotals } from '@sofiapp/shared/campaigns';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

/**
 * How much is left to go out (sent, failed or skipped over recipients). Delivery is not progress: it
 * depends on the recipient's phone and would leave the bar stuck as if sending had stopped.
 */
export function ProgressBar({ totals, compact = false }: { totals: CampaignTotals; compact?: boolean }): ReactElement {
  const { processed, percent } = campaignProgress(totals);
  return (
    <View className="gap-1.5">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text className={compact ? 'text-xs text-muted-foreground' : 'text-sm'} style={{ fontVariant: ['tabular-nums'] }}>
          {formatCount(processed)} de {formatCount(totals.destinatarios)} procesados
        </Text>
        <Text className="text-xs text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
          {percent}%
        </Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Avance de la campaña"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <View className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </View>
    </View>
  );
}
