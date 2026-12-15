import { formatRelativeTime } from '@sofiapp/core';
import type { TrafficLightDTO } from '@sofiapp/shared/leads';
import type { ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { leadsHooks } from './hooks';
import { StageDot } from './lead-ui';

function lightLabel(key: string | null, byKey: Map<string, TrafficLightDTO>): string {
  if (key === null) return 'Sin clasificar';
  return byKey.get(key)?.label ?? key;
}

/** Who changed the traffic light, from what to what, and when (HU-CRM-04), newest first. */
export function TrafficLightHistory({
  leadId,
  trafficLights,
}: {
  leadId: string;
  trafficLights: readonly TrafficLightDTO[];
}): ReactElement {
  const colors = useThemeColors();
  const history = leadsHooks.useTrafficLightHistory(leadId);
  const byKey = new Map(trafficLights.map((t) => [t.key, t]));
  const entries = history.data?.pages.flatMap((p) => p.data) ?? [];

  if (history.isPending) {
    return <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando el historial" />;
  }
  if (history.isError && entries.length === 0) {
    return (
      <View className="gap-2">
        <Text className="text-sm text-muted-foreground">No se pudo cargar el historial.</Text>
        <Button variant="outline" className="self-start" onPress={() => void history.refetch()}>
          <Text>Reintentar</Text>
        </Button>
      </View>
    );
  }
  if (entries.length === 0) {
    return <Text className="text-sm text-muted-foreground">Aún no se ha cambiado el semáforo de este lead.</Text>;
  }
  return (
    <View className="gap-3">
      {entries.map((entry) => {
        const from = lightLabel(entry.de, byKey);
        const to = lightLabel(entry.a, byKey);
        const who = entry.actor?.nombre ?? 'Alguien';
        return (
          <View
            key={entry.id}
            accessible
            accessibilityLabel={`${who} cambió el semáforo de ${from} a ${to}, ${formatRelativeTime(entry.at)}`}
            className="flex-row gap-3"
          >
            <View className="pt-1.5">
              <StageDot color={entry.a ? byKey.get(entry.a)?.color : undefined} size={8} />
            </View>
            <View className="flex-1">
              <Text className="text-sm">
                {from} → <Text className="text-sm font-semibold">{to}</Text>
              </Text>
              <Text className="text-xs text-muted-foreground">
                {who}, {formatRelativeTime(entry.at)}
              </Text>
            </View>
          </View>
        );
      })}
      {history.hasNextPage ? (
        <Button
          variant="ghost"
          className="self-start px-0"
          disabled={history.isFetchingNextPage}
          onPress={() => void history.fetchNextPage()}
        >
          <Text>{history.isFetchingNextPage ? 'Cargando…' : 'Ver cambios anteriores'}</Text>
        </Button>
      ) : null}
    </View>
  );
}
