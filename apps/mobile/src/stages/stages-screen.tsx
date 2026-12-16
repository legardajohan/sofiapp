import { FlashList } from '@shopify/flash-list';
import { isApiError } from '@sofiapp/api-client';
import { moveDown, moveUp, stagesForManagement } from '@sofiapp/core';
import type { ManagedStageDTO } from '@sofiapp/shared/catalog';
import { Stack } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useMemo, type ReactElement } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { CATALOG_NO_ACCESS, catalogHooks, useCanConfigure } from '@/catalog/hooks';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Text } from '@/components/ui/text';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { useIsOnline } from '@/lib/online-manager';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useStagePanels } from './stage-panels';
import { StageRow } from './stage-row';

const TITLE = 'Etapas del embudo';

/**
 * Pipeline stages (MOB-15): the funnel in order with how many leads each one has, «Subir» and «Bajar»
 * (optimistic, rolled back with the API's message), and create, edit, archive and delete in sheets.
 * The board of this phone sees each change at once (`invalidateCatalog`); the web, when it refetches.
 */
export function StagesScreen(): ReactElement {
  const colors = useThemeColors();
  const allowed = useCanConfigure();
  const online = useIsOnline();
  const list = catalogHooks.useStagesWithUsage(allowed);
  const reorder = catalogHooks.useReorderStages();
  const panels = useStagePanels(list.data ?? []);

  const stages = useMemo(() => stagesForManagement(list.data ?? []), [list.data]);
  const activeCount = stages.filter((s) => s.activo).length;

  const move = useCallback(
    (ids: string[] | null) => {
      if (!ids) return;
      reorder.mutate(ids, { onError: (error) => showActionError('No se pudo cambiar el orden', error) });
    },
    [reorder],
  );
  const onMoveUp = useCallback((stage: ManagedStageDTO) => move(moveUp(list.data ?? [], stage.id)), [move, list.data]);
  const onMoveDown = useCallback((stage: ManagedStageDTO) => move(moveDown(list.data ?? [], stage.id)), [move, list.data]);

  const header = (
    <Stack.Screen
      options={{
        title: TITLE,
        headerRight: allowed
          ? () => (
              <Pressable
                testID="stages-create"
                accessibilityRole="button"
                accessibilityLabel="Nueva etapa"
                accessibilityState={{ disabled: !online }}
                disabled={!online}
                onPress={panels.openCreate}
                hitSlop={6}
                className={`h-11 w-11 items-center justify-center rounded-full active:bg-accent ${online ? '' : 'opacity-40'}`}
              >
                <Plus size={24} color={colors.primary} />
              </Pressable>
            )
          : undefined,
      }}
    />
  );

  if (!allowed || (isApiError(list.error) && list.error.status === 403)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Stack.Screen options={{ title: TITLE }} />
        <StateMessage {...CATALOG_NO_ACCESS} />
      </View>
    );
  }

  let body: ReactElement;
  if (list.isPending) {
    body = <SkeletonRows label="Cargando etapas" />;
  } else if (list.isError && stages.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar las etapas"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void list.refetch() }}
      />
    );
  } else if (stages.length === 0) {
    body = <StateMessage title="Aún no hay etapas" description="Toca + para crear la primera etapa del embudo." />;
  } else {
    body = (
      <FlashList
        testID="stages-list"
        data={stages}
        keyExtractor={(stage) => stage.id}
        ListHeaderComponent={
          <Text className="px-4 pb-2 pt-3 text-sm text-muted-foreground">
            El orden de arriba abajo es el del embudo. Toca una etapa para editarla, archivarla o eliminarla.
          </Text>
        }
        renderItem={({ item, index }) => (
          <StageRow
            stage={item}
            canMoveUp={item.activo && index > 0}
            canMoveDown={item.activo && index < activeCount - 1}
            disabled={!online || reorder.isPending}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
            onOpenActions={panels.openActions}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {header}
      <OfflineBanner />
      <View className="flex-1">{body}</View>

      {panels.sheets}
    </View>
  );
}
