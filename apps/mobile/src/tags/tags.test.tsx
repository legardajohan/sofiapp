import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import type { CompanyRole } from '@sofiapp/shared/auth';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { tag, tags } from '@/catalog/__fakes__/catalog-fixtures';
import { useToast } from '@/components/toast';
import { catalogApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { TagsScreen } from './tags-screen';

// MOB-15 criteria 3, 4 and 5: create, edit and delete tags (traffic-light ones warn and keep their
// meaning), visibility by role, and offline.

jest.mock('expo-router', () => ({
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

async function renderScreen(): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      <TagsScreen />
      <PortalHost />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  onlineManager.setOnline(true);
  signIn('asesor');
  api.tags.list.mockResolvedValue(tags());
});

afterAll(() => onlineManager.setOnline(true));

describe('Tags', () => {
  it('lists traffic-light tags first, with what they mean, then the rest by name', async () => {
    await renderScreen();
    const list = await screen.findByTestId('tags-list');
    expect(within(list).getAllByTestId(/^tag-t\d$/).map((r) => r.props.testID)).toEqual(['tag-t2', 'tag-t3', 'tag-t1']);
    expect(screen.getByText('Semáforo: La conversación progresa')).toBeOnTheScreen();
  });

  it('creates a tag with a name and a color', async () => {
    api.tags.create.mockResolvedValue(tag({ id: 't9', nombre: 'VIP', color: '#DC2626' }));
    await renderScreen();
    await screen.findByTestId('tags-list');

    await fireEvent.press(screen.getByTestId('tags-create'));
    expect(screen.getByTestId('tag-form-save')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('tag-form-name'), ' VIP ');
    await fireEvent.press(screen.getByTestId('color-#DC2626'));
    await fireEvent.press(screen.getByTestId('tag-form-save'));

    await waitFor(() => expect(api.tags.create).toHaveBeenCalledWith({ nombre: 'VIP', color: '#DC2626' }));
    await waitFor(() => expect(useToast.getState().toast).toMatchObject({ title: 'Etiqueta creada', description: '«VIP»' }));
  });

  it('edits a traffic-light tag, saying it keeps its meaning', async () => {
    api.tags.update.mockResolvedValue(tag({ id: 't2', nombre: 'Va bien', semaforo: 'verde' }));
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText('Editar la etiqueta Avanza'));

    expect(screen.getByText(/conserva su significado/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('tag-form-name'), 'Va bien');
    await fireEvent.press(screen.getByTestId('tag-form-save'));

    await waitFor(() => expect(api.tags.update).toHaveBeenCalledWith('t2', { nombre: 'Va bien', color: '#16A34A' }));
  });

  it('shows the API message when the name is taken, keeping what was typed', async () => {
    api.tags.create.mockRejectedValue(createApiError(409, { message: 'Ya existe una etiqueta con ese nombre.' }));
    await renderScreen();
    await screen.findByTestId('tags-list');
    await fireEvent.press(screen.getByTestId('tags-create'));
    await fireEvent.changeText(screen.getByTestId('tag-form-name'), 'Interesado');
    await fireEvent.press(screen.getByTestId('tag-form-save'));

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('No se pudo crear la etiqueta', 'Ya existe una etiqueta con ese nombre.'),
    );
    expect(screen.getByTestId('tag-form-name').props.value).toBe('Interesado');
  });

  it('deletes only after a red confirmation', async () => {
    api.tags.remove.mockResolvedValue(undefined);
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText('Eliminar la etiqueta Becado'));

    expect(api.tags.remove).not.toHaveBeenCalled();
    expect(screen.getByText('Se quitará de los contactos que la tengan. No se puede deshacer.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('tag-delete-confirm'));

    await waitFor(() => expect(api.tags.remove).toHaveBeenCalledWith('t3'));
    await waitFor(() => expect(useToast.getState().toast).toMatchObject({ title: 'Etiqueta eliminada' }));
  });

  it('warns what deleting a traffic-light tag stops', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText('Eliminar la etiqueta Avanza'));
    expect(screen.getByText(/la clasificación automática dejarán de usarla/)).toBeOnTheScreen();
  });

  it('without a company role it explains it and asks nothing', async () => {
    signIn(undefined);
    await renderScreen();
    expect(await screen.findByText('Esta configuración no está disponible para tu rol')).toBeOnTheScreen();
    expect(api.tags.list).not.toHaveBeenCalled();
  });

  it('offline keeps the list and turns create, edit and delete off', async () => {
    await renderScreen();
    await screen.findByTestId('tags-list');
    await act(async () => {
      onlineManager.setOnline(false);
    });

    expect(screen.getByTestId('tags-create')).toBeDisabled();
    expect(screen.getByLabelText('Editar la etiqueta Becado')).toBeDisabled();
    expect(screen.getByLabelText('Eliminar la etiqueta Becado')).toBeDisabled();
  });
});
