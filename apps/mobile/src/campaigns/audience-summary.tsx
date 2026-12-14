import { describeAudience, formatCount, formatResolvedRange } from '@sofiapp/core';
import type { CampaignDetailDTO } from '@sofiapp/shared/campaigns';
import { Users } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Field, Section } from '@/contacts/section';
import { useThemeColors } from '@/theme/use-theme-colors';

/** Who the campaign is for (HU-MARK-07): where the audience came from, how many, and the tag. */
export function AudienceSummary({ campaign }: { campaign: CampaignDetailDTO }): ReactElement {
  const colors = useThemeColors();
  const audience = campaign.audiencia;
  const tag = campaign.etiqueta ?? null;
  const range =
    audience?.tipo === 'mensajes_recientes' && audience.desde && audience.hasta
      ? formatResolvedRange(audience.desde, audience.hasta, audience.zonaHoraria ?? 'UTC')
      : null;

  return (
    <Section icon={<Users size={18} color={colors.mutedForeground} />} title="Audiencia">
      <Field label="Origen">
        <Text className="text-sm">{audience ? describeAudience(audience) : 'Por filtros de contacto'}</Text>
        {range ? (
          <Text className="text-xs text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
            {range} ({audience?.zonaHoraria})
          </Text>
        ) : null}
      </Field>
      <Field label="Destinatarios">
        <Text className="text-sm" style={{ fontVariant: ['tabular-nums'] }}>
          {formatCount(campaign.totales.destinatarios)}
        </Text>
      </Field>
      <Field label="Etiqueta">
        {tag ? (
          <View className="gap-0.5">
            <View className="flex-row items-center gap-1.5 self-start rounded-full bg-muted px-2 py-0.5">
              {/* The tag's color is data chosen by the company, not a UI token. */}
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />
              <Text className="text-xs">{tag.nombre}</Text>
            </View>
            <Text className="text-xs text-muted-foreground">Solo la reciben los envíos que salieron bien.</Text>
          </View>
        ) : (
          <Text className="text-sm text-muted-foreground">Sin etiqueta</Text>
        )}
      </Field>
    </Section>
  );
}
