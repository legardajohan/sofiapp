import { FlashList } from '@shopify/flash-list';
import { isApiError } from '@sofiapp/api-client';
import {
  coordinatorScopeFilter,
  COORDINATOR_SCOPE_LABEL,
  creatableRoles,
  userSectionsByRole,
  type CoordinatorScope,
  type UserAction,
} from '@sofiapp/core';
import type { ManagedUserDTO, ManageUsersFilters, UserStateFilter } from '@sofiapp/shared/users';
import { Stack, useRouter } from 'expo-router';
import { Plus, Search } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { Chips, type ChipOption } from '@/components/chips';
import { useThemeColors } from '@/theme/use-theme-colors';
import { DeletionRequests } from './deletion-requests';
import { usePeople, useCanManageUsers, usersHooks, useViewer } from './hooks';
import { PasswordSheet } from './password-sheet';
import { RetireFlow, type RetireMode } from './retire-flow';
import { RoleSheet } from './role-sheet';
import { SeatUsage } from './seat-usage';
import { UserActionsSheet } from './user-actions-sheet';
import { UserRow } from './user-row';

export const NO_ACCESS = {
  title: 'La gestión de usuarios no está disponible para tu rol',
  description: 'Pídele al administrador de tu empresa que te dé acceso.',
} as const;

const STATE_OPTIONS: readonly ChipOption<UserStateFilter>[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'true', label: 'Activos' },
  { value: 'false', label: 'Inactivos' },
];

const SCOPE_OPTIONS: readonly ChipOption<CoordinatorScope>[] = (['all', 'mine', 'unassigned'] as const).map((value) => ({
  value,
  label: COORDINATOR_SCOPE_LABEL[value],
}));

const SEARCH_DEBOUNCE_MS = 250;

function useDebounced(value: string): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return debounced;
}

type Item = { kind: 'header'; key: string; label: string; count: number } | { kind: 'user'; key: string; user: ManagedUserDTO };

/** Which sheet or dialog is open, on whom. One at a time, like the conversation actions. */
type Panel =
  | { kind: 'actions'; user: ManagedUserDTO }
  | { kind: 'role'; user: ManagedUserDTO }
  | { kind: 'password'; user: ManagedUserDTO }
  | { kind: 'retire'; user: ManagedUserDTO; mode: RetireMode };

/**
 * Users (MOB-18): the company's people by role, with the quota and, for administrators, the account
 * deletion requests. What can be done on each person comes from the API (`acciones`).
 */
export function UsersScreen(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const allowed = useCanManageUsers();
  const viewer = useViewer();
  const selfId = viewer.user?.sub ?? '';

  const [state, setState] = useState<UserStateFilter>('todos');
  const [scope, setScope] = useState<CoordinatorScope>('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const filters = useMemo<ManageUsersFilters>(
    () => ({
      activo: state,
      ...(viewer.isCoordinator ? coordinatorScopeFilter(scope, selfId) : {}),
      ...(q ? { q } : {}),
    }),
    [state, scope, q, viewer.isCoordinator, selfId],
  );

  const list = usersHooks.useManage(filters, allowed);
  const seats = usersHooks.useSeatUsage(allowed);
  const requests = usersHooks.useDeletionRequests(allowed && viewer.isAdmin);
  const setUserState = usersHooks.useSetState();
  const { coordinators } = usePeople();
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = useCallback(() => setPanel(null), []);

  const users = useMemo(() => list.data ?? [], [list.data]);
  const coordinatorName = useMemo(
    () =>
      new Map(
        [...coordinators, ...users.filter((u) => u.rolEmpresa === 'coordinador')].map((c) => [c.id, c.nombre] as const),
      ),
    [coordinators, users],
  );
  const items = useMemo<Item[]>(
    () =>
      userSectionsByRole(users).flatMap((section) => [
        { kind: 'header' as const, key: `h-${section.key}`, label: section.label, count: section.users.length },
        ...section.users.map((user) => ({ kind: 'user' as const, key: user.id, user })),
      ]),
    [users],
  );
  // «Cambiar rol» only when there is more than one role to choose (the web shows no selector then).
  const choosesRole = creatableRoles(viewer.user).length > 1;
  const openActions = useCallback((user: ManagedUserDTO) => setPanel({ kind: 'actions', user }), []);

  function runAction(action: UserAction, user: ManagedUserDTO): void {
    switch (action) {
      case 'edit':
        setPanel(null);
        router.push(`/users/${user.id}/edit`);
        return;
      case 'changeRole':
        setPanel({ kind: 'role', user });
        return;
      case 'resetPassword':
        setPanel({ kind: 'password', user });
        return;
      case 'deactivate':
        setPanel({ kind: 'retire', user, mode: 'deactivate' });
        return;
      case 'delete':
        setPanel({ kind: 'retire', user, mode: 'delete' });
        return;
      case 'reactivate':
        // Reversible: no confirmation. A full seat answers 429 with the neutral text.
        setPanel(null);
        setUserState.mutate(
          { id: user.id, body: { activo: true } },
          { onError: (error) => showActionError(`No se pudo reactivar a ${user.nombre}`, error) },
        );
        return;
    }
  }

  const deletable = useCallback(
    (userId: string) => users.some((u) => u.id === userId && u.acciones?.eliminar === true),
    [users],
  );
  const deleteFromRequest = useCallback(
    (userId: string) => {
      const user = users.find((u) => u.id === userId);
      if (user) setPanel({ kind: 'retire', user, mode: 'delete' });
    },
    [users],
  );

  const title = viewer.isCoordinator ? 'Mi equipo' : 'Usuarios';
  const header = (
    <Stack.Screen
      options={{
        title,
        headerRight: allowed
          ? () => (
              <Pressable
                testID="users-create"
                accessibilityRole="button"
                accessibilityLabel={creatableRoles(viewer.user).length > 1 ? 'Crear usuario' : 'Crear asesor'}
                onPress={() => router.push('/users/new')}
                hitSlop={6}
                className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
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
        <Stack.Screen options={{ title }} />
        <StateMessage {...NO_ACCESS} />
      </View>
    );
  }

  const filtered = state !== 'todos' || q !== '' || scope !== 'all';
  let body: ReactElement;
  if (list.isPending) {
    body = <SkeletonRows label="Cargando usuarios" />;
  } else if (list.isError && users.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar los usuarios"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void list.refetch() }}
      />
    );
  } else if (users.length === 0) {
    body = filtered ? (
      <StateMessage title="Nadie coincide con estos filtros" description="Prueba con otro nombre o estado." />
    ) : (
      <StateMessage
        title={viewer.isCoordinator ? 'Tu equipo aún no tiene asesores' : 'Aún no hay usuarios'}
        description="Toca + para dar de alta a la primera persona."
      />
    );
  } else {
    body = (
      <FlashList
        testID="users-list"
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.kind}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) =>
          item.kind === 'header' ? (
            <View className="flex-row items-baseline gap-2 bg-background px-4 pb-1 pt-5">
              <Text accessibilityRole="header" className="text-sm font-semibold text-muted-foreground">
                {item.label}
              </Text>
              <Text className="text-sm tabular-nums text-muted-foreground">{item.count}</Text>
            </View>
          ) : (
            <UserRow
              user={item.user}
              isSelf={item.user.id === selfId}
              coordinatorName={item.user.coordinadorId ? coordinatorName.get(item.user.coordinadorId) : undefined}
              onOpenActions={openActions}
            />
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => {
              void list.refetch();
              void seats.refetch();
              if (viewer.isAdmin) void requests.refetch();
            }}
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
      {seats.data ? <SeatUsage seats={seats.data} /> : null}
      {requests.data ? (
        <DeletionRequests requests={requests.data} canDelete={deletable} onDelete={deleteFromRequest} />
      ) : null}
      <View className="gap-2 pb-2 pt-3">
        <View className="mx-4 flex-row items-center gap-2 rounded-md border border-input bg-background pl-3">
          <Search size={18} color={colors.mutedForeground} />
          <Input
            testID="users-search"
            accessibilityLabel="Buscar por nombre o correo"
            placeholder="Buscar por nombre o correo"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            className="flex-1 border-0 pl-0"
          />
        </View>
        <Chips options={STATE_OPTIONS} value={state} onChange={setState} label="Estado" testID="users-state" scroll />
        {viewer.isCoordinator ? (
          <Chips options={SCOPE_OPTIONS} value={scope} onChange={setScope} label="Equipo" testID="users-scope" scroll />
        ) : null}
      </View>
      <View className="flex-1">{body}</View>

      {panel ? (
        <UserActionsSheet
          user={panel.user}
          open={panel.kind === 'actions'}
          onClose={close}
          onAction={runAction}
          hideRoleAction={!choosesRole}
        />
      ) : null}
      {panel?.kind === 'role' ? <RoleSheet key={panel.user.id} user={panel.user} open onClose={close} /> : null}
      {panel?.kind === 'password' ? <PasswordSheet key={panel.user.id} user={panel.user} open onClose={close} /> : null}
      {panel?.kind === 'retire' ? (
        <RetireFlow key={`${panel.mode}-${panel.user.id}`} user={panel.user} mode={panel.mode} onClose={close} />
      ) : null}
    </View>
  );
}
