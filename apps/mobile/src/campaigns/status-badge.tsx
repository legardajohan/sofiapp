import { CAMPAIGN_STATUS_LABEL } from '@sofiapp/core';
import type { CampaignState } from '@sofiapp/shared/campaigns';
import { Clock } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

// The web's variants: «Cancelada» is not destructive (it is the admin's decision, not a failure),
// so it never reads like «Fallida».
const BOX: Record<CampaignState, string> = {
  borrador: 'border-border bg-background',
  programada: 'border-transparent bg-secondary',
  en_curso: 'border-transparent bg-primary',
  pausada: 'border-transparent bg-secondary',
  completada: 'border-success/20 bg-success-subtle',
  cancelada: 'border-border bg-background',
  fallida: 'border-destructive/20 bg-destructive-subtle',
};
const LABEL: Record<CampaignState, string> = {
  borrador: 'text-muted-foreground',
  programada: 'text-secondary-foreground',
  en_curso: 'text-primary-foreground',
  pausada: 'text-secondary-foreground',
  completada: 'text-success',
  cancelada: 'text-muted-foreground',
  fallida: 'text-destructive',
};

interface StatusBadgeProps {
  state: CampaignState;
  /** HU-CONF-01: sending, but waiting for the company's sending hours to open. */
  heldUntil?: string | null;
}

export function StatusBadge({ state, heldUntil }: StatusBadgeProps): ReactElement {
  const colors = useThemeColors();
  if (state === 'en_curso' && heldUntil) {
    // Not a failure nor the admin's pause: the company's hours. A quiet tone, with a clock.
    return (
      <View className="flex-row items-center gap-1 self-start rounded-md bg-secondary px-1.5 py-px">
        <Clock size={12} color={colors.secondaryForeground} />
        <Text className="text-xs font-medium text-secondary-foreground">Esperando horario</Text>
      </View>
    );
  }
  return (
    <View className={cn('self-start rounded-md border px-1.5 py-px', BOX[state])}>
      <Text className={cn('text-xs font-medium', LABEL[state])}>{CAMPAIGN_STATUS_LABEL[state]}</Text>
    </View>
  );
}
