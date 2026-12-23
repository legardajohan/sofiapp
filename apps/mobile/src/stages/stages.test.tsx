import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import type { CompanyRole } from '@sofiapp/shared/auth';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { Alert } from 'react-native';
import { stage, stages } from '@/catalog/__fakes__/catalog-fixtures';
import { useToast } from '@/components/toast';
import { catalogApi } from '@/lib/api';
import { moreEntriesFor } from '@/navigation/mobile-nav-config';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { StagesScreen } from './stages-screen';

// MOB-15 criteria 1, 2, 4 and 5: create, edit, archive, delete (empty, with reassignment, the entry
// stage, a lead landing in between), «Subir»/«Bajar» with rollback, visibility by role, and offline.

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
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
  catalogApi: {
    stages: { list: jest.fn(), create: jest.fn(), update: jest.fn(), reorder: jest.fn(), remove: jest.fn() },
    tags: { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() },
  },
}));

const api = jest.mocked(catalogApi);

function signIn(rolEmpresa: CompanyRole | undefined): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      email: 'u1@empresa.co',
      rol: 'admin',
      ...(rolEmpresa ? { rolEmpresa } : {}),
      tenantId: 't1',
      esPrincipal: false,
      puedeGestionarAdministradores: false,
    },
  });
}

async function renderScreen(children: ReactElement = <StagesScreen />): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      {children}
      <PortalHost />
    </TestProviders>,
  );
}

async function setOnline(online: boolean): Promise<void> {
  await act(async () => {
    onlineManager.setOnline(online);
  });
}

/** The stage keys as the list shows them, top to bottom. */
function shownOrder(): string[] {
  return within(screen.getByTestId('stages-list'))
    .getAllByTestId(/^stage-(?!up|down)/)
    .map((row) => row.props.testID.replace('stage-', ''));
}

async function openActions(key: string): Promise<void> {
  const row = await screen.findByTestId(`stage-${key}`);
  await fireEvent.press(within(row).getAllByRole('button')[0]!);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  onlineManager.setOnline(true);
  signIn('administrador');
  api.stages.list.mockResolvedValue(stages());
});

afterAll(() => onlineManager.setOnline(true));

describe('Stages list', () => {
  it('shows the funnel in order with its leads, archived stages last and without arrows', async () => {
    await renderScreen();
    await screen.findByTestId('stages-list');
    expect(api.stages.list).toHaveBeenCalledWith({ withUsage: true });
    expect(shownOrder()).toEqual(['nuevo', 'visita', 'gestion', 'viejo']);
    expect(screen.getByText('2 leads')).toBeOnTheScreen();
    expect(screen.getByText('Archivada, Sin leads')).toBeOnTheScreen();
    expect(screen.queryByTestId('stage-up-viejo')).toBeNull();
    // The ends of the funnel do not move further.
    expect(screen.getByLabelText('Subir Nuevo')).toBeDisabled();
    expect(screen.getByLabelText('Bajar En gestión')).toBeDisabled();
  });
});

describe('Reorder', () => {
  it('«Bajar» sends every id in the new order and the list moves at once', async () => {
    let resolve: (value: never[]) => void = () => undefined;
    api.stages.reorder.mockImplementation(() => new Promise((r) => (resolve = r)));
    await renderScreen();
    await screen.findByTestId('stages-list');

    await fireEvent.press(screen.getByLabelText('Bajar Nuevo'));

    expect(api.stages.reorder).toHaveBeenCalledWith(['e2', 'e1', 'e3', 'e4']);
    // Optimistic: before the API answers.
    await waitFor(() => expect(shownOrder()).toEqual(['visita', 'nuevo', 'gestion', 'viejo']));
    await act(async () => resolve([]));
  });

  it('goes back to the previous order with the API message when it fails', async () => {
    api.stages.reorder.mockRejectedValue(createApiError(400, { message: 'El orden no coincide con las etapas.' }));
    await renderScreen();
    await screen.findByTestId('stages-list');

    await fireEvent.press(screen.getByLabelText('Subir En gestión'));

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('No se pudo cambiar el orden', 'El orden no coincide con las etapas.'),
    );
    expect(shownOrder()).toEqual(['nuevo', 'visita', 'gestion', 'viejo']);
  });
});

describe('Create and edit', () => {
  it('creates a stage with a name and a shared color, and says so', async () => {
    api.stages.create.mockResolvedValue(stage({ id: 'e9', key: 'demo', label: 'Demo', color: '#7C3AED', orden: 3 }));
    await renderScreen();
    await screen.findByTestId('stages-list');

    await fireEvent.press(screen.getByTestId('stages-create'));
    // Nothing to save without a name.
    expect(screen.getByTestId('stage-form-save')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('stage-form-name'), '  Demo ');
    await fireEvent.press(screen.getByTestId('color-#7C3AED'));
    expect(screen.getByTestId('color-#7C3AED')).toBeChecked();
    await fireEvent.press(screen.getByTestId('stage-form-save'));

    await waitFor(() => expect(api.stages.create).toHaveBeenCalledWith({ label: 'Demo', color: '#7C3AED' }));
    await waitFor(() => expect(useToast.getState().toast).toMatchObject({ title: 'Etapa creada' }));
  });

  it('edits only what changed, including archiving it with the switch', async () => {
    api.stages.update.mockResolvedValue(stage({ id: 'e2' }));
    await renderScreen();
    await openActions('visita');
    await fireEvent.press(await screen.findByLabelText('Editar'));

    // Unchanged: nothing to save.
    expect(screen.getByTestId('stage-form-save')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('stage-form-name'), 'Visita hecha');
    await fireEvent.press(screen.getByTestId('stage-form-active'));
    await fireEvent.press(screen.getByTestId('stage-form-save'));

    await waitFor(() => expect(api.stages.update).toHaveBeenCalledWith('e2', { label: 'Visita hecha', activo: false }));
  });

  it('the entry stage only edits: it explains why and cannot be archived or deleted', async () => {
    await renderScreen();
    await openActions('nuevo');

    expect(await screen.findByText(/no eliminar ni archivar/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Eliminar')).toBeNull();
    expect(screen.queryByLabelText('Archivar')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Editar'));
    expect(screen.queryByTestId('stage-form-active')).toBeNull();
  });

  it('reactivates an archived stage without asking', async () => {
    api.stages.update.mockResolvedValue(stage({ id: 'e4' }));
    await renderScreen();
    await openActions('viejo');
    await fireEvent.press(await screen.findByLabelText('Reactivar'));
    await waitFor(() => expect(api.stages.update).toHaveBeenCalledWith('e4', { activo: true }));
  });
});

describe('Delete', () => {
  it('an empty stage is confirmed in red, then deleted', async () => {
    api.stages.remove.mockResolvedValue(undefined);
    await renderScreen();
    await openActions('visita');
    await fireEvent.press(await screen.findByLabelText('Eliminar'));

    expect(api.stages.remove).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByTestId('stage-delete-confirm'));

    await waitFor(() => expect(api.stages.remove).toHaveBeenCalledWith('e2', { moveTo: undefined }));
    await waitFor(() => expect(useToast.getState().toast).toMatchObject({ title: 'Etapa eliminada' }));
  });

  it('a stage with leads asks where they go, offering only the other active stages', async () => {
    api.stages.remove.mockResolvedValue(undefined);
    await renderScreen();
    await openActions('gestion');
    await fireEvent.press(await screen.findByLabelText('Eliminar'));

    const group = await screen.findByLabelText('Mover los 2 leads a…');
    expect(within(group).getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Nuevo', 'Visita agendada']);
    expect(screen.getByTestId('stage-move-and-delete')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('move-to-e2'));
    await fireEvent.press(screen.getByTestId('stage-move-and-delete'));

    await waitFor(() => expect(api.stages.remove).toHaveBeenCalledWith('e3', { moveTo: 'e2' }));
    await waitFor(() => expect(useToast.getState().toast).toMatchObject({ title: 'Leads movidos y etapa eliminada' }));
  });

  it('a stage with leads can be archived instead', async () => {
    api.stages.update.mockResolvedValue(stage({ id: 'e3' }));
    await renderScreen();
    await openActions('gestion');
    await fireEvent.press(await screen.findByLabelText('Eliminar'));
    await fireEvent.press(await screen.findByTestId('stage-archive-instead'));

    await waitFor(() => expect(api.stages.update).toHaveBeenCalledWith('e3', { activo: false }));
    expect(api.stages.remove).not.toHaveBeenCalled();
  });

  it('if a lead lands between loading and confirming, the 409 turns into the destination choice', async () => {
    api.stages.remove.mockRejectedValueOnce(createApiError(409, { message: 'En uso.', motivo: 'en_uso', enUso: 1 }));
    await renderScreen();
    await openActions('visita');
    await fireEvent.press(await screen.findByLabelText('Eliminar'));
    await fireEvent.press(await screen.findByTestId('stage-delete-confirm'));

    expect(await screen.findByLabelText('Mover el lead a…')).toBeOnTheScreen();
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

describe('Access and offline', () => {
  it.each<CompanyRole>(['administrador', 'coordinador', 'asesor'])('«Más» offers stages and tags to %s', (role) => {
    const keys = moreEntriesFor({ rol: 'admin', rolEmpresa: role }).map((e) => e.key);
    expect(keys).toEqual(expect.arrayContaining(['stages', 'tags']));
  });

  it('«Más» hides them without a company role', () => {
    const keys = moreEntriesFor({ rol: 'admin' }).map((e) => e.key);
    expect(keys).not.toContain('stages');
    expect(keys).not.toContain('tags');
  });

  it('without a company role it explains it and asks nothing', async () => {
    signIn(undefined);
    await renderScreen();
    expect(await screen.findByText('Esta configuración no está disponible para tu rol')).toBeOnTheScreen();
    expect(api.stages.list).not.toHaveBeenCalled();
  });

  it('a 403 from the API shows the same message', async () => {
    api.stages.list.mockRejectedValue(createApiError(403, { message: 'No autorizado.' }));
    await renderScreen();
    expect(await screen.findByText('Esta configuración no está disponible para tu rol')).toBeOnTheScreen();
  });

  it('offline keeps the list and turns every action off', async () => {
    await renderScreen();
    await screen.findByTestId('stages-list');
    await setOnline(false);

    expect(screen.getByTestId('stages-create')).toBeDisabled();
    expect(screen.getByLabelText('Bajar Nuevo')).toBeDisabled();
    await openActions('visita');
    expect(await screen.findByText('Sin conexión: podrás hacer cambios cuando vuelva la red.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Eliminar'));
    expect(screen.queryByTestId('stage-delete-confirm')).toBeNull();
  });
});
