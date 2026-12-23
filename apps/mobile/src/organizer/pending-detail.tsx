import { manageableFromOrganizer, pendingClientName, reminderMoment, scheduleLabel } from '@sofiapp/core';
import { useRouter } from 'expo-router';
import { CalendarClock, History, MessagesSquare } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { StateMessage } from '@/components/list-states';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Field, Section } from '@/contacts/section';
import { formatDateTime } from '@/contacts/format';
import { isApiError } from '@sofiapp/api-client';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showPendingError } from './feedback';
import { useOrganizerFilters } from './filters.store';
import { HistoryTimeline } from './history-timeline';
import { organizerHooks } from './hooks';
import { useManagePending } from './manage.store';
import { StateBadge } from './state-badge';

/**
 * One pending task (MOB-13 D5): what, for whom, when, who owns it and its whole history. Opened from
 * the list, the in-app reminder or a push that only carries its id.
 */
export function PendingDetail({ id }: { id: string }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const detail = organizerHooks.useDetail(id);
  const history = organizerHooks.useHistory(id);
  const reopen = organizerHooks.useReopen();
  const openManage = useManagePending((s) => s.open);
  const filterByClient = useOrganizerFilters((s) => s.filterByClient);

  if (detail.isPending) {
    return <ActivityIndicator className="flex-1" color={colors.mutedForeground} accessibilityLabel="Cargando pendiente" />;
  }
  if (detail.isError || !detail.data) {
    const missing = isApiError(detail.error) && (detail.error.status === 404 || detail.error.status === 403);
    return missing ? (
      <StateMessage
        title="Este pendiente ya no está disponible"
        description="Puede que lo hayan eliminado o que no tengas acceso a él."
        action={{ label: 'Ir al Organizador', onPress: () => router.navigate('/organizer') }}
      />
    ) : (
      <StateMessage
        title="No se pudo cargar el pendiente"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void detail.refetch() }}
      />
    );
  }

  const item = detail.data;
  const client = pendingClientName(item.cliente);
  const open = item.estado !== 'cerrado';
  const manageable = manageableFromOrganizer(item);

  function reopenIt(): void {
    reopen.mutate(
      { id: item.id, clienteId: item.clienteId },
      { onError: (error) => showPendingError('No se pudo reabrir el pendiente', error) },
    );
  }

  return (
    <ScrollView
      contentContainerClassName="gap-4 p-4 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={detail.isRefetching}
          onRefresh={() => {
            void detail.refetch();
            void history.refetch();
          }}
          tintColor={colors.mutedForeground}
        />
      }
    >
      <View className="gap-2 px-1">
        <StateBadge state={item.estado} />
        <Text accessibilityRole="header" className="text-xl font-semibold" selectable>
          {client}
        </Text>
        <Text className="text-base" selectable>
          {item.descripcion}
        </Text>
      </View>

      <View className="gap-2">
        {open ? (
          <View className="flex-row gap-2">
            <Button className="flex-1" testID="detail-close" onPress={() => openManage('close', manageable)}>
              <Text>Cerrar</Text>
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              testID="detail-postpone"
              onPress={() => openManage('postpone', manageable)}
            >
              <Text>Posponer</Text>
            </Button>
          </View>
        ) : (
          <Button variant="outline" testID="detail-reopen" disabled={reopen.isPending} onPress={reopenIt}>
            <Text>{reopen.isPending ? 'Reabriendo…' : 'Reabrir'}</Text>
          </Button>
        )}
        <Button
          variant="ghost"
          accessibilityLabel={`Abrir la conversación con ${client}`}
          onPress={() => router.push(`/conversations/${item.clienteId}`)}
        >
          <MessagesSquare size={18} color={colors.primary} />
          <Text className="text-primary">Abrir conversación</Text>
        </Button>
      </View>

      <Section icon={<CalendarClock size={18} color={colors.mutedForeground} />} title="Programación">
        <Field label="Fecha">
          <Text className="text-sm">{scheduleLabel(item.programadoDia, item.programadoHora)}</Text>
        </Field>
        {open && item.avisoAt ? (
          <Field label="Aviso">
            <Text className="text-sm">
              {item.avisoAntesMin > 0 ? `${item.avisoAntesMin} min antes · ` : ''}
              {reminderMoment(item.recordatorioAt)}
            </Text>
          </Field>
        ) : null}
        <Field label="Responsable">
          <Text className="text-sm">{item.responsable.nombre ?? 'Sin responsable'}</Text>
        </Field>
        {item.vecesPospuesto > 0 ? (
          <Field label="Pospuesto">
            <Text className="text-sm" style={{ fontVariant: ['tabular-nums'] }}>
              {item.vecesPospuesto} {item.vecesPospuesto === 1 ? 'vez' : 'veces'}
            </Text>
          </Field>
        ) : null}
        {item.cerradoAt ? (
          <Field label="Cerrado">
            <Text className="text-sm">
              {formatDateTime(item.cerradoAt)}
              {item.cerradoPor?.nombre ? `, por ${item.cerradoPor.nombre}` : ''}
            </Text>
          </Field>
        ) : null}
        <Button
          variant="ghost"
          className="self-start px-0"
          onPress={() => {
            filterByClient(item.clienteId, client);
            router.navigate('/organizer');
          }}
        >
          <Text className="text-primary">Ver pendientes de este contacto</Text>
        </Button>
      </Section>

      <Section icon={<History size={18} color={colors.mutedForeground} />} title="Historial">
        {history.isPending ? (
          <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando historial" />
        ) : history.isError ? (
          <Text className="text-sm text-muted-foreground">No se pudo cargar el historial.</Text>
        ) : (
          <HistoryTimeline events={history.data} />
        )}
      </Section>
    </ScrollView>
  );
}
