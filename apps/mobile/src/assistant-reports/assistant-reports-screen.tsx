import { FlashList } from '@shopify/flash-list';
import { isApiError } from '@sofiapp/api-client';
import type { MessageReportDTO, MessageReportStatusDTO } from '@sofiapp/shared/inbox';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { Chips, type ChipOption } from '@/components/chips';
import { useThemeColors } from '@/theme/use-theme-colors';
import { messageReportsHooks, useCanSeeAssistantReports } from './hooks';
import { ReportCard } from './report-card';

export const NO_ACCESS = {
  title: 'Los reportes del asistente no están disponibles para tu rol',
  description: 'Pídele al administrador de tu empresa que te dé acceso.',
} as const;

const TABS: readonly ChipOption<MessageReportStatusDTO>[] = [
  { value: 'open', label: 'Pendientes' },
  { value: 'reviewed', label: 'Revisados' },
];

/** The web's empty texts: what will show up here, and when. */
const EMPTY: Readonly<Record<MessageReportStatusDTO, { title: string; description: string }>> = {
  open: {
    title: 'No hay reportes pendientes',
    description:
      'Cuando alguien del equipo marque una respuesta de Sofi como ofensiva o incorrecta desde la app, aparecerá aquí.',
  },
  reviewed: {
    title: 'Todavía no has revisado reportes',
    description: 'Los reportes que marques como revisados quedan aquí, con quién los revisó y cuándo.',
  },
};

/**
 * Asistente IA › Reportes (MOB-19): Sofi's answers the team flagged, pending and reviewed. Each one
 * opens its conversation; a pending one can be marked as reviewed (the API records who and when).
 */
export function AssistantReportsScreen(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const allowed = useCanSeeAssistantReports();
  const [status, setStatus] = useState<MessageReportStatusDTO>('open');
  const query = messageReportsHooks.useListPages(status, allowed);
  const review = messageReportsHooks.useReview();
  const reports = query.data?.pages.flatMap((p) => p.data) ?? [];

  const openConversation = useCallback(
    (report: MessageReportDTO) => router.push(`/conversations/${report.clienteId}`),
    [router],
  );
  const { mutate: reviewReport } = review;
  const markReviewed = useCallback(
    (report: MessageReportDTO) =>
      reviewReport(report.id, { onError: (error) => showActionError('No se pudo marcar el reporte', error) }),
    [reviewReport],
  );
  const reviewingId = review.isPending ? review.variables : undefined;

  let body: ReactElement;
  if (!allowed || (isApiError(query.error) && query.error.status === 403)) {
    body = <StateMessage {...NO_ACCESS} />;
  } else if (query.isPending) {
    body = <SkeletonRows label="Cargando los reportes" />;
  } else if (query.isError && reports.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar los reportes"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else if (reports.length === 0) {
    body = <StateMessage {...EMPTY[status]} />;
  } else {
    body = (
      <FlashList
        testID="assistant-reports-list"
        data={reports}
        keyExtractor={(r) => r.id}
        extraData={reviewingId}
        renderItem={({ item }) => (
          <ReportCard
            report={item}
            reviewing={reviewingId === item.id}
            onOpenConversation={openConversation}
            onReview={markReviewed}
          />
        )}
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
      {allowed ? (
        <View className="py-2">
          <Chips options={TABS} value={status} onChange={setStatus} label="Estado de los reportes" testID="reports-tab" scroll />
        </View>
      ) : null}
      <View className="flex-1">{body}</View>
    </View>
  );
}
