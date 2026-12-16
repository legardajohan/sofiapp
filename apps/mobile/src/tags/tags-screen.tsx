import { FlashList } from '@shopify/flash-list';
import { isApiError } from '@sofiapp/api-client';
import type { TagDTO } from '@sofiapp/shared/catalog';
import { Stack } from 'expo-router';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { CatalogChip } from '@/catalog/color-picker';
import { CATALOG_NO_ACCESS, catalogHooks, useCanConfigure } from '@/catalog/hooks';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { showToast } from '@/components/toast';
import { Text } from '@/components/ui/text';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { useIsOnline } from '@/lib/online-manager';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { DeleteTagDialog, TagFormSheet, TRAFFIC_LIGHT_HELP, type TagFormValues } from './tag-sheets';

const TITLE = 'Etiquetas';

type Panel = { kind: 'form'; tag: TagDTO | null } | { kind: 'delete'; tag: TagDTO };

function IconButton({
  label,
  onPress,
  disabled,
  testID,
  children,
}: {
  label: string;
  onPress(): void;
  disabled: boolean;
  testID: string;
  children: ReactElement;
}): ReactElement {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn('h-11 w-11 items-center justify-center rounded-full active:bg-accent', disabled && 'opacity-40')}
    >
      {children}
    </Pressable>
  );
}

/** Traffic-light tags first (they are the system's), then the rest by name. */
function sortTags(tags: readonly TagDTO[]): TagDTO[] {
  return [...tags].sort((a, b) => {
    if ((a.semaforo === null) !== (b.semaforo === null)) return a.semaforo === null ? 1 : -1;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

/**
 * Tags (MOB-15): the company's tags painted as the inbox paints them, with edit and delete on each
 * row and «Nueva etiqueta» in the header. Same hooks and keys as the web; the inbox selectors see the
 * change at once.
 */
export function TagsScreen(): ReactElement {
  const colors = useThemeColors();
  const allowed = useCanConfigure();
  const online = useIsOnline();
  const list = catalogHooks.useTags(allowed);
  const create = catalogHooks.useCreateTag();
  const update = catalogHooks.useUpdateTag();
  const remove = catalogHooks.useDeleteTag();
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = useCallback(() => setPanel(null), []);
  const tags = useMemo(() => sortTags(list.data ?? []), [list.data]);

  function submit(tag: TagDTO | null, values: TagFormValues): void {
    const done = (title: string) => (): void => {
      setPanel(null);
      showToast(title, `«${values.nombre}»`);
    };
    if (tag) {
      update.mutate(
        { id: tag.id, body: values },
        { onSuccess: done('Etiqueta guardada'), onError: (error) => showActionError('No se pudo guardar la etiqueta', error) },
      );
    } else {
      create.mutate(values, {
        onSuccess: done('Etiqueta creada'),
        onError: (error) => showActionError('No se pudo crear la etiqueta', error),
      });
    }
  }

  function confirmDelete(tag: TagDTO): void {
    remove.mutate(tag.id, {
      onSuccess: () => {
        setPanel(null);
        showToast('Etiqueta eliminada', `«${tag.nombre}»`);
      },
      onError: (error) => showActionError('No se pudo eliminar la etiqueta', error),
    });
  }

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
    body = <SkeletonRows label="Cargando etiquetas" />;
  } else if (list.isError && tags.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar las etiquetas"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void list.refetch() }}
      />
    );
  } else if (tags.length === 0) {
    body = (
      <StateMessage
        title="Aún no hay etiquetas"
        description="Toca + para crear la primera y clasificar las conversaciones de la bandeja."
      />
    );
  } else {
    body = (
      <FlashList
        testID="tags-list"
        data={tags}
        keyExtractor={(tag) => tag.id}
        renderItem={({ item }) => (
          <View testID={`tag-${item.id}`} className="min-h-16 flex-row items-center gap-2 border-b border-border py-2 pl-4 pr-2">
            <View className="flex-1 gap-1">
              <CatalogChip label={item.nombre} color={item.color} />
              {item.semaforo ? (
                <Text className="text-sm text-muted-foreground">
                  {`Semáforo: ${TRAFFIC_LIGHT_HELP[item.semaforo] ?? item.semaforo}`}
                </Text>
              ) : null}
            </View>
            <IconButton
              testID={`tag-edit-${item.id}`}
              label={`Editar la etiqueta ${item.nombre}`}
              disabled={!online}
              onPress={() => setPanel({ kind: 'form', tag: item })}
            >
              <Pencil size={20} color={colors.foreground} />
            </IconButton>
            <IconButton
              testID={`tag-delete-${item.id}`}
              label={`Eliminar la etiqueta ${item.nombre}`}
              disabled={!online}
              onPress={() => setPanel({ kind: 'delete', tag: item })}
            >
              <Trash2 size={20} color={colors.destructive} />
            </IconButton>
          </View>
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
      <Stack.Screen
        options={{
          title: TITLE,
          headerRight: () => (
            <Pressable
              testID="tags-create"
              accessibilityRole="button"
              accessibilityLabel="Nueva etiqueta"
              accessibilityState={{ disabled: !online }}
              disabled={!online}
              onPress={() => setPanel({ kind: 'form', tag: null })}
              hitSlop={6}
              className={cn('h-11 w-11 items-center justify-center rounded-full active:bg-accent', !online && 'opacity-40')}
            >
              <Plus size={24} color={colors.primary} />
            </Pressable>
          ),
        }}
      />
      <OfflineBanner />
      <View className="flex-1">{body}</View>
      {panel?.kind === 'form' ? (
        <TagFormSheet
          key={panel.tag?.id ?? 'new'}
          tag={panel.tag}
          pending={create.isPending || update.isPending}
          disabled={!online}
          onClose={close}
          onSubmit={(values) => submit(panel.tag, values)}
        />
      ) : null}
      {panel?.kind === 'delete' ? (
        <DeleteTagDialog tag={panel.tag} pending={remove.isPending} onClose={close} onConfirm={() => confirmDelete(panel.tag)} />
      ) : null}
    </View>
  );
}
