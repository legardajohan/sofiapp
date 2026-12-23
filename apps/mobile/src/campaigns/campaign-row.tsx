import { CAMPAIGN_STATUS_LABEL } from '@sofiapp/core';
import type { CampaignDTO } from '@sofiapp/shared/campaigns';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { formatDateTime } from '@/contacts/format';
import { ProgressBar } from './progress-bar';
import { StatusBadge } from './status-badge';

/** The moment that matters for each state: when it will go out, when it went out, or when created. */
export function whenOf(campaign: CampaignDTO): string {
  if (campaign.estado === 'programada' && campaign.programadaPara) return `Programada para ${formatDateTime(campaign.programadaPara)}`;
  if (campaign.finalizadaAt) return `Terminó ${formatDateTime(campaign.finalizadaAt)}`;
  if (campaign.iniciadaAt) return `Empezó ${formatDateTime(campaign.iniciadaAt)}`;
  return `Creada ${formatDateTime(campaign.createdAt)}`;
}

interface CampaignRowProps {
  campaign: CampaignDTO;
  onPress(campaign: CampaignDTO): void;
}

/** One campaign in the list: its name, state, progress once it started, and its moment. */
export const CampaignRow = memo(function CampaignRow({ campaign, onPress }: CampaignRowProps): ReactElement {
  const started = campaign.totales.destinatarios > 0 && campaign.estado !== 'borrador' && campaign.estado !== 'programada';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${campaign.nombre}. ${CAMPAIGN_STATUS_LABEL[campaign.estado]}. ${whenOf(campaign)}`}
      accessibilityHint="Abre la campaña"
      testID={`campaign-${campaign.id}`}
      onPress={() => onPress(campaign)}
      className="min-h-[76px] gap-2 px-6 py-3 active:bg-accent"
    >
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 text-base font-semibold" numberOfLines={1}>
          {campaign.nombre}
        </Text>
        <StatusBadge state={campaign.estado} heldUntil={campaign.retenidaHasta} />
      </View>
      {started ? <ProgressBar totals={campaign.totales} compact /> : null}
      <Text className="text-xs text-muted-foreground" numberOfLines={1}>
        {whenOf(campaign)}
      </Text>
    </Pressable>
  );
});
