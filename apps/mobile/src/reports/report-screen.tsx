import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactElement, ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { isForbidden, NO_ACCESS, useCanSeeReports } from './hooks';
import { PeriodFilter } from './period-filter';

interface ReportScreenProps<T> {
  /** The query that decides the screen's state (the main one of the report). */
  query: UseQueryResult<T>;
  /** Extra queries refreshed with the pull. */
  also?: readonly { refetch(): unknown }[];
  /** Line under the period: the resolved range, the zone… */
  subtitle?(data: T): string;
  children(data: T): ReactNode;
}

/**
 * The frame of a report (MOB-17 D10): period, the four states, pull to refresh and the role gate.
 * While another period loads, the previous data stays (`keepPreviousData`).
 */
export function ReportScreen<T>({ query, also = [], subtitle, children }: ReportScreenProps<T>): ReactElement {
  const colors = useThemeColors();
  const allowed = useCanSeeReports();
  if (!allowed || isForbidden(query.error)) return <StateMessage {...NO_ACCESS} />;

  let body: ReactNode;
  if (query.data !== undefined) {
    body = (
      <View className="gap-4 pb-10" style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
        {subtitle ? (
          <Text className="px-4 text-xs text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
            {subtitle(query.data)}
          </Text>
        ) : null}
        {children(query.data)}
      </View>
    );
  } else if (query.isError) {
    body = (
      <StateMessage
        title="No pudimos cargar el reporte"
        description="Revisa tu conexión y vuelve a intentarlo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else {
    body = <SkeletonRows label="Cargando reporte" count={5} />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching && !query.isPlaceholderData}
          onRefresh={() => {
            void query.refetch();
            for (const q of also) void q.refetch();
          }}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <PeriodFilter />
      {body}
    </ScrollView>
  );
}
