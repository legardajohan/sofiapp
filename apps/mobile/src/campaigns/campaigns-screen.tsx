import { FlashList } from '@shopify/flash-list';
import { isApiError } from '@sofiapp/api-client';
import type { CampaignDTO, CampaignState } from '@sofiapp/shared/campaigns';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { useThemeColors } from '@/theme/use-theme-colors';
import { CampaignRow } from './campaign-row';
import { campaignsHooks, useCanSeeCampaigns } from './hooks';
import { StateFilter } from './state-filter';

export const NO_ACCESS = {
  title: 'Las campañas no están disponibles para tu rol',
  description: 'Pídele al administrador de tu empresa que te dé acceso.',
} as const;

/**
 * Campaigns (MOB-16 D4): each one with its state and progress, filterable by state. Following and
 * controlling only: creating a campaign stays in the web.
 */
export function CampaignsScreen(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const allowed = useCanSeeCampaigns();
  const [state, setState] = useState<CampaignState | undefined>(undefined);
  const query = campaignsHooks.useListPages(state, allowed);
  const campaigns = query.data?.pages.flatMap((p) => p.data) ?? [];
  const open = useCallback((c: CampaignDTO) => router.push(`/campaigns/${c.id}`), [router]);

  let body: ReactElement;
  if (!allowed || (isApiError(query.error) && query.error.status === 403)) {
    body = <StateMessage {...NO_ACCESS} />;
  } else if (query.isPending) {
    body = <SkeletonRows label="Cargando campañas" />;
  } else if (query.isError && campaigns.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar las campañas"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else if (campaigns.length === 0) {
    body = state ? (
      <StateMessage title="No hay campañas en este estado" description="Prueba con otro filtro." />
    ) : (
      <StateMessage
        title="Aún no tienes campañas"
        description="Las campañas se crean desde la versión web. Aquí podrás seguir su avance y controlarlas."
      />
    );
  } else {
    body = (
      <FlashList
        testID="campaigns-list"
        data={campaigns}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <CampaignRow campaign={item} onPress={open} />}
        ItemSeparatorComponent={() => <View className="ml-6 h-px bg-border" />}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListFooterComponent={
          query.isFetchingNextPage ? <ActivityIndicator className="py-4" color={colors.mutedForeground} /> : null
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {allowed ? <StateFilter value={state} onChange={setState} /> : null}
      <View className="flex-1">{body}</View>
    </View>
  );
}
