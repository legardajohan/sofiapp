import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import type { CompanyRole } from '@sofiapp/shared/auth';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { Alert } from 'react-native';
import { inboxApi, usersApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { ALL_ACTIONS, company, deletionRequest, managedUser, NO_ACTIONS, seats, tenantUser } from './__fakes__/user-fixtures';
import { UserFormScreen } from './form/user-form-screen';
import { UsersScreen } from './users-screen';

// MOB-18 criteria 1–9: list by role with the quota, row actions exactly as the API sends them,
// protected principal, access by role, retire with pending conversations and team, deletion
// requests, the form, and never a word about a plan.

const mockRouter = { push: jest.fn(), back: jest.fn() };
const mockPreventRemove = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: (prevent: boolean, callback: unknown) => mockPreventRemove(prevent, callback),
  // The header is the stack's: render its title and right action so they can be checked here.
  Stack: {
    Screen: ({ options }: { options?: { title?: string; headerRight?: () => ReactNode } }) => {
      const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
      return (
        <>
          {options?.title ? <Text testID="header-title">{options.title}</Text> : null}
          {options?.headerRight?.() ?? null}
        </>
      );
    },
  },
}));
jest.mock('@/lib/api', () => ({
  usersApi: {
    manage: jest.fn(),
    get: jest.fn(),
    seatUsage: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    setState: jest.fn(),
    resetPassword: jest.fn(),
    remove: jest.fn(),
    deletionRequests: jest.fn(),
    dismissDeletionRequest: jest.fn(),
  },
  inboxApi: { listTenantUsers: jest.fn() },
  conversationActionsApi: {},
  sendWindowApi: {},
}));

const api = jest.mocked(usersApi);
const inbox = jest.mocked(inboxApi);

function signIn(rolEmpresa: CompanyRole | undefined, over: { esPrincipal?: boolean } = {}): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      email: 'u1@empresa.co',
      rol: 'admin',
      ...(rolEmpresa ? { rolEmpresa } : {}),
      tenantId: 't1',
      esPrincipal: over.esPrincipal ?? false,
      puedeGestionarAdministradores: false,
    },
  });
}

async function renderIn(children: ReactElement): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      {children}
      <PortalHost />
    </TestProviders>,
  );
}

async function openActions(id: string): Promise<void> {
  await fireEvent.press(await screen.findByTestId(`user-actions-${id}`));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  signIn('administrador');
  api.manage.mockResolvedValue(company());
  api.seatUsage.mockResolvedValue(seats());
  api.deletionRequests.mockResolvedValue([]);
  api.setState.mockImplementation(async (id) => managedUser({ id, nombre: id }));
  api.remove.mockImplementation(async (id) => managedUser({ id, nombre: id }));
  api.update.mockImplementation(async (id) => managedUser({ id, nombre: id }));
  inbox.listTenantUsers.mockResolvedValue(company().filter((u) => u.activo).map(tenantUser) as never);
});

describe('UsersScreen — list', () => {
  it('groups by role, marks the principal, the inactive and the viewer, with the quota and no plan', async () => {
    await renderIn(<UsersScreen />);
    expect(await screen.findByText('Pablo')).toBeOnTheScreen();
    expect(screen.getByText('Administradores')).toBeOnTheScreen();
    expect(screen.getByText('Coordinadores')).toBeOnTheScreen();
    expect(screen.getByText('Asesores')).toBeOnTheScreen();
    expect(within(screen.getByTestId('user-row-p1')).getByText('Principal')).toBeOnTheScreen();
    expect(within(screen.getByTestId('user-row-a2')).getByText('Inactivo')).toBeOnTheScreen();
    expect(within(screen.getByTestId('user-row-u1')).getByText('Tú')).toBeOnTheScreen();
    expect(within(screen.getByTestId('user-row-a1')).getByText('Equipo de Carla')).toBeOnTheScreen();
    expect(await screen.findByText('Usuarios activos: 4 de 5')).toBeOnTheScreen();
    expect(screen.getByText('Administradores: 2 de 3')).toBeOnTheScreen();
    expect(screen.queryByText(/plan/i)).toBeNull();
    expect(screen.getByTestId('header-title')).toHaveTextContent('Usuarios');
  });

  it('with the users quota full, says how to free a seat, never a plan', async () => {
    api.seatUsage.mockResolvedValue(seats({ usuarios: { usado: 5, limite: 5 } }));
    await renderIn(<UsersScreen />);
    expect(await screen.findByText('Para dar de alta a otra persona, desactiva o elimina a alguien.')).toBeOnTheScreen();
    expect(screen.queryByText(/plan|ampl/i)).toBeNull();
  });

  it('without a limit shows only the count', async () => {
    api.seatUsage.mockResolvedValue(seats({ usuarios: { usado: 9, limite: null } }));
    await renderIn(<UsersScreen />);
    expect(await screen.findByText('Usuarios activos: 9')).toBeOnTheScreen();
  });

  it('filters by state and by search', async () => {
    await renderIn(<UsersScreen />);
    await screen.findByText('Pablo');
    await fireEvent.press(screen.getByTestId('users-state-false'));
    await waitFor(() => expect(api.manage).toHaveBeenLastCalledWith({ activo: 'false' }));
    await fireEvent.changeText(screen.getByTestId('users-search'), 'and');
    await waitFor(() => expect(api.manage).toHaveBeenLastCalledWith({ activo: 'false', q: 'and' }));
  });

  it('shows the empty and error states', async () => {
    api.manage.mockRejectedValue(new Error('offline'));
    await renderIn(<UsersScreen />);
    expect(await screen.findByText('No se pudieron cargar los usuarios', {}, { timeout: 8000 })).toBeOnTheScreen();
    api.manage.mockResolvedValue([]);
    await fireEvent.press(screen.getByText('Reintentar'));
    expect(await screen.findByText('Aún no hay usuarios')).toBeOnTheScreen();
  }, 15000);
});

describe('UsersScreen — access', () => {
  it('an advisor never reaches the list', async () => {
    signIn('asesor');
    await renderIn(<UsersScreen />);
    expect(screen.getByText('La gestión de usuarios no está disponible para tu rol')).toBeOnTheScreen();
    expect(api.manage).not.toHaveBeenCalled();
  });

  it('a 403 says the same', async () => {
    api.manage.mockRejectedValue(createApiError(403, { message: 'No autorizado.' }));
    await renderIn(<UsersScreen />);
    expect(await screen.findByText('La gestión de usuarios no está disponible para tu rol')).toBeOnTheScreen();
  });

  it('a coordinator sees «Mi equipo», its scope and no deletion requests', async () => {
    signIn('coordinador');
    await renderIn(<UsersScreen />);
    await screen.findByText('Pablo');
    expect(screen.getByTestId('header-title')).toHaveTextContent('Mi equipo');
    expect(api.deletionRequests).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('users-scope-mine'));
    await waitFor(() => expect(api.manage).toHaveBeenLastCalledWith({ activo: 'todos', coordinadorId: 'u1' }));
    await fireEvent.press(screen.getByTestId('users-scope-unassigned'));
    await waitFor(() => expect(api.manage).toHaveBeenLastCalledWith({ activo: 'todos', coordinadorId: 'ninguno' }));
  });
});

describe('UsersScreen — row actions come from the API', () => {
  it('offers every allowed action', async () => {
    await renderIn(<UsersScreen />);
    await openActions('c1');
    for (const label of ['Editar datos', 'Cambiar rol', 'Restablecer contraseña', 'Desactivar', 'Eliminar']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(screen.queryByText('Reactivar')).toBeNull();
  });

  it('the principal and the viewer have no actions button', async () => {
    await renderIn(<UsersScreen />);
    await screen.findByText('Pablo');
    expect(screen.queryByTestId('user-actions-p1')).toBeNull();
    expect(screen.queryByTestId('user-actions-u1')).toBeNull();
    expect(within(screen.getByTestId('user-row-u1')).getByText('Cambiar mi contraseña')).toBeOnTheScreen();
  });

  it('a mix offers only what the API allowed (an inactive person: Reactivar)', async () => {
    await renderIn(<UsersScreen />);
    await openActions('a2');
    expect(screen.getByText('Reactivar')).toBeOnTheScreen();
    for (const label of ['Editar datos', 'Cambiar rol', 'Restablecer contraseña', 'Desactivar', 'Eliminar']) {
      expect(screen.queryByText(label)).toBeNull();
    }
    await fireEvent.press(screen.getByText('Reactivar'));
    await waitFor(() => expect(api.setState).toHaveBeenCalledWith('a2', { activo: true }));
  });

  it('a reactivation over the seat limit shows the neutral text', async () => {
    api.setState.mockRejectedValue(
      createApiError(429, { message: 'Límite del plan alcanzado para "usuarios".', code: 'USAGE_LIMIT', metric: 'usuarios' }),
    );
    await renderIn(<UsersScreen />);
    await openActions('a2');
    await fireEvent.press(screen.getByText('Reactivar'));
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'No se pudo reactivar a Bea',
        'Llegaste al límite de usuarios activos. Desactiva o elimina a alguien para dar de alta a otra persona.',
      ),
    );
  });

  it('a coordinator has no role to change (only advisors)', async () => {
    signIn('coordinador');
    await renderIn(<UsersScreen />);
    await openActions('a1');
    expect(screen.getByText('Editar datos')).toBeOnTheScreen();
    expect(screen.queryByText('Cambiar rol')).toBeNull();
  });

  it('edit opens the full-screen form', async () => {
    await renderIn(<UsersScreen />);
    await openActions('a1');
    await fireEvent.press(screen.getByText('Editar datos'));
    expect(mockRouter.push).toHaveBeenCalledWith('/users/a1/edit');
  });
});

describe('UsersScreen — retire', () => {
  it('deactivate asks first, warns about the sessions, and sends', async () => {
    await renderIn(<UsersScreen />);
    await openActions('a1');
    await fireEvent.press(screen.getByText('Desactivar'));
    expect(await screen.findByText('¿Desactivar a Andrés?')).toBeOnTheScreen();
    expect(screen.getByText(/se cierran sus sesiones en todos sus dispositivos/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('retire-confirm'));
    await waitFor(() => expect(api.setState).toHaveBeenCalledWith('a1', { activo: false }));
  });

  it('with conversations and a team (409) asks where they go and tries again', async () => {
    api.setState.mockRejectedValueOnce(
      createApiError(409, { code: 'USER_HAS_DEPENDENCIES', asignadas: 3, flujos: 1, asesores: 2, message: 'Pendiente.' }),
    );
    await renderIn(<UsersScreen />);
    await openActions('c1');
    await fireEvent.press(screen.getByText('Desactivar'));
    await fireEvent.press(await screen.findByTestId('retire-confirm'));
    expect(await screen.findByText('Antes de desactivar a Carla')).toBeOnTheScreen();
    expect(screen.getByText('Sus 3 conversaciones asignadas')).toBeOnTheScreen();
    expect(screen.getByText('Los 2 asesores de su equipo')).toBeOnTheScreen();
    expect(screen.getByText(/También aparece en 1 flujo/)).toBeOnTheScreen();
    expect(screen.getByTestId('retire-resolve')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('conversations-reassign'));
    await fireEvent.press(await screen.findByTestId('conversations-to-a1'));
    await fireEvent.press(screen.getByTestId('team-release'));
    await fireEvent.press(screen.getByTestId('retire-resolve'));
    await waitFor(() =>
      expect(api.setState).toHaveBeenLastCalledWith('c1', {
        activo: false,
        conversaciones: { accion: 'reasignar', destinoId: 'a1' },
        equipo: { accion: 'liberar' },
      }),
    );
  });

  it('delete asks first and sends', async () => {
    await renderIn(<UsersScreen />);
    await openActions('a1');
    await fireEvent.press(screen.getByText('Eliminar'));
    expect(await screen.findByText('¿Eliminar a Andrés?')).toBeOnTheScreen();
    expect(screen.getByText(/No se puede deshacer/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('retire-confirm'));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('a1', {}));
  });
});

describe('UsersScreen — role and password', () => {
  it('a coordinator with a team changing role resolves the team in the same sheet', async () => {
    api.update.mockRejectedValueOnce(
      createApiError(409, { code: 'USER_HAS_DEPENDENCIES', asignadas: 0, flujos: 0, asesores: 1, message: 'Equipo.' }),
    );
    await renderIn(<UsersScreen />);
    await openActions('c1');
    await fireEvent.press(screen.getByText('Cambiar rol'));
    expect(await screen.findByText('Rol de Carla')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('role-asesor'));
    expect(screen.getByText('Se cerrarán sus sesiones en todos sus dispositivos.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('role-save'));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('c1', { rolEmpresa: 'asesor', coordinadorId: null }));
    expect(await screen.findByText('El asesor de su equipo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('team-release'));
    await fireEvent.press(screen.getByTestId('role-save'));
    await waitFor(() =>
      expect(api.update).toHaveBeenLastCalledWith('c1', {
        rolEmpresa: 'asesor',
        coordinadorId: null,
        equipo: { accion: 'liberar' },
      }),
    );
  });

  it('resets a password after checking length and confirmation', async () => {
    api.resetPassword.mockResolvedValue(undefined);
    await renderIn(<UsersScreen />);
    await openActions('a1');
    await fireEvent.press(screen.getByText('Restablecer contraseña'));
    await fireEvent.changeText(await screen.findByTestId('password-new'), 'corta');
    await fireEvent.press(screen.getByTestId('password-save'));
    expect(screen.getByText('Usa al menos 8 caracteres.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('password-new'), 'nueva-clave');
    await fireEvent.changeText(screen.getByTestId('password-confirm'), 'nueva-clave');
    await fireEvent.press(screen.getByTestId('password-save'));
    await waitFor(() => expect(api.resetPassword).toHaveBeenCalledWith('a1', 'nueva-clave'));
  });
});

describe('UsersScreen — deletion requests', () => {
  beforeEach(() => api.deletionRequests.mockResolvedValue([deletionRequest()]));

  it('deletes the account through the delete flow', async () => {
    await renderIn(<UsersScreen />);
    await fireEvent.press(await screen.findByTestId('deletion-delete-r1'));
    expect(await screen.findByText('¿Eliminar a Andrés?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('retire-confirm'));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('a1', {}));
  });

  it('dismisses after confirming', async () => {
    api.dismissDeletionRequest.mockResolvedValue({ id: 'r1', status: 'dismissed', requestedAt: '' });
    await renderIn(<UsersScreen />);
    await fireEvent.press(await screen.findByTestId('deletion-dismiss-r1'));
    expect(await screen.findByText('¿Descartar la solicitud de Andrés?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('deletion-dismiss-confirm'));
    await waitFor(() => expect(api.dismissDeletionRequest).toHaveBeenCalledWith('r1'));
  });

  it('without permission to delete that person, only offers to dismiss', async () => {
    api.manage.mockResolvedValue(company().map((u) => (u.id === 'a1' ? { ...u, acciones: NO_ACTIONS } : u)));
    await renderIn(<UsersScreen />);
    expect(await screen.findByTestId('deletion-dismiss-r1')).toBeOnTheScreen();
    expect(screen.queryByTestId('deletion-delete-r1')).toBeNull();
  });
});

describe('UserFormScreen', () => {
  it('creates someone with the chosen role and goes back', async () => {
    api.create.mockResolvedValue(managedUser({ id: 'n1', nombre: 'Nora' }));
    await renderIn(<UserFormScreen />);
    await fireEvent.press(screen.getByTestId('user-form-save'));
    expect(screen.getByText('Escribe el nombre completo.')).toBeOnTheScreen();
    expect(screen.getByText('Elige qué puede hacer esta persona.')).toBeOnTheScreen();
    expect(api.create).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('user-form-name'), 'Nora Díaz');
    await fireEvent.changeText(screen.getByTestId('user-form-email'), 'nora@empresa.co');
    await fireEvent.changeText(screen.getByTestId('user-form-password'), 'clave-segura');
    await fireEvent.press(screen.getByTestId('user-form-role-asesor'));
    expect(mockPreventRemove).toHaveBeenLastCalledWith(true, expect.any(Function));
    await fireEvent.press(screen.getByTestId('user-form-save'));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({
        nombre: 'Nora Díaz',
        email: 'nora@empresa.co',
        password: 'clave-segura',
        rolEmpresa: 'asesor',
      }),
    );
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  });

  it('a create over the seat limit shows the neutral text and keeps what was typed', async () => {
    api.create.mockRejectedValue(
      createApiError(429, { message: 'Límite del plan alcanzado para "usuarios".', code: 'USAGE_LIMIT', metric: 'usuarios' }),
    );
    signIn('coordinador');
    await renderIn(<UserFormScreen />);
    await fireEvent.changeText(screen.getByTestId('user-form-name'), 'Nora Díaz');
    await fireEvent.changeText(screen.getByTestId('user-form-email'), 'nora@empresa.co');
    await fireEvent.changeText(screen.getByTestId('user-form-password'), 'clave-segura');
    await fireEvent.press(screen.getByTestId('user-form-save'));
    // A coordinator only creates advisors, for their own team.
    await waitFor(() => expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ rolEmpresa: 'asesor', coordinadorId: 'u1' })));
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'No se pudo crear el usuario',
        'Llegaste al límite de usuarios activos. Desactiva o elimina a alguien para dar de alta a otra persona.',
      ),
    );
    expect(screen.getByTestId('user-form-name').props.value).toBe('Nora Díaz');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('edits only what changed and shows the API field errors', async () => {
    api.get.mockResolvedValue(managedUser({ id: 'a1', nombre: 'Andrés', email: 'a1@empresa.co', acciones: ALL_ACTIONS }));
    api.update.mockRejectedValueOnce(
      createApiError(400, { message: 'Error de validación.', errors: [{ path: 'email', message: 'Email inválido.' }] }),
    );
    await renderIn(<UserFormScreen userId="a1" />);
    await fireEvent.changeText(await screen.findByTestId('user-form-name'), 'Andrés Pérez');
    expect(screen.queryByTestId('user-form-password')).toBeNull();
    await fireEvent.press(screen.getByTestId('user-form-save'));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('a1', { nombre: 'Andrés Pérez' }));
    expect(await screen.findByText('Email inválido.')).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});
