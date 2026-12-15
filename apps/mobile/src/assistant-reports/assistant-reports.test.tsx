import { createApiError } from '@sofiapp/api-client';
import { formatReportDate } from '@sofiapp/core';
import type { CompanyRole } from '@sofiapp/shared/auth';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { messageReportsApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { page, report } from './__fakes__/report-fixtures';
import { AssistantReportsScreen } from './assistant-reports-screen';

// MOB-19 criteria 1–6: tabs, the card, open the conversation, mark as reviewed, empty and error
// states, more pages, and access by role.

const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/api', () => ({
  messageReportsApi: { list: jest.fn(), review: jest.fn() },
  conversationActionsApi: {},
  inboxApi: {},
  sendWindowApi: {},
}));

const api = jest.mocked(messageReportsApi);

function signIn(rolEmpresa: CompanyRole | undefined): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      email: 'ana@empresa.co',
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
      <AssistantReportsScreen />
    </TestProviders>,
  );
}

const OPEN = report({ id: 'r1' });
const REVIEWED = report({
  id: 'r2',
  reason: 'offensive',
  status: 'reviewed',
  messageText: null,
  comment: null,
  contactName: null,
  reviewedBy: { id: 'u1', nombre: 'Ana' },
  reviewedAt: '2026-12-11T16:30:00.000Z',
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  signIn('administrador');
  api.list.mockImplementation(async (status) => page(status === 'open' ? [OPEN] : [REVIEWED]));
});

describe('AssistantReportsScreen', () => {
  it('opens on Pendientes and shows the whole report', async () => {
    await renderScreen();
    const card = within(await screen.findByTestId('report-r1'));
    expect(api.list).toHaveBeenCalledWith('open', 1);
    expect(card.getByText('Incorrecto')).toBeOnTheScreen();
    expect(card.getByText('Laura Gómez')).toBeOnTheScreen();
    expect(card.getByText(formatReportDate(OPEN.createdAt))).toBeOnTheScreen();
    expect(card.getByText('El curso empieza cuando diga tu asesor.')).toBeOnTheScreen();
    expect(card.getByText(/^Pedro: La fecha de inicio no es esa\.$/)).toBeOnTheScreen();
    expect(card.getByText('Reportado por Pedro')).toBeOnTheScreen();
    expect(card.getByText('Marcar como revisado')).toBeOnTheScreen();
  });

  it('Revisados shows who reviewed and when, and a message that no longer exists', async () => {
    await renderScreen();
    await screen.findByTestId('report-r1');
    await fireEvent.press(screen.getByTestId('reports-tab-reviewed'));
    const card = within(await screen.findByTestId('report-r2'));
    expect(api.list).toHaveBeenLastCalledWith('reviewed', 1);
    expect(card.getByText('Ofensivo')).toBeOnTheScreen();
    expect(card.getByText('Contacto sin nombre')).toBeOnTheScreen();
    expect(card.getByText('El mensaje ya no está disponible.')).toBeOnTheScreen();
    expect(card.getByText(`Revisado por Ana el ${formatReportDate(REVIEWED.reviewedAt ?? '')}`)).toBeOnTheScreen();
    expect(card.queryByText('Marcar como revisado')).toBeNull();
  });

  it('opens the conversation of the contact', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('report-open-r1'));
    expect(mockRouter.push).toHaveBeenCalledWith('/conversations/c1');
  });

  it('marking as reviewed moves it from Pendientes to Revisados', async () => {
    let reviewed = false;
    api.list.mockImplementation(async (status) =>
      status === 'open' ? page(reviewed ? [] : [OPEN]) : page(reviewed ? [{ ...OPEN, ...REVIEWED, id: 'r1' }] : []),
    );
    api.review.mockImplementation(async () => {
      reviewed = true;
      return { ...OPEN, status: 'reviewed' };
    });
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('report-review-r1'));
    await waitFor(() => expect(api.review).toHaveBeenCalledWith('r1'));
    expect(await screen.findByText('No hay reportes pendientes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('reports-tab-reviewed'));
    expect(await screen.findByText(/^Revisado por Ana el /)).toBeOnTheScreen();
  });

  it('a failed review says so and keeps the report', async () => {
    api.review.mockRejectedValue(createApiError(404, { message: 'Reporte no encontrado.' }));
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('report-review-r1'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('No se pudo marcar el reporte', 'Reporte no encontrado.'));
    expect(screen.getByTestId('report-r1')).toBeOnTheScreen();
  });

  it('shows the empty text of each tab', async () => {
    api.list.mockResolvedValue(page([]));
    await renderScreen();
    expect(await screen.findByText('No hay reportes pendientes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('reports-tab-reviewed'));
    expect(await screen.findByText('Todavía no has revisado reportes')).toBeOnTheScreen();
  });

  it('shows the error state and retries', async () => {
    api.list.mockRejectedValue(new Error('offline'));
    await renderScreen();
    expect(await screen.findByText('No se pudieron cargar los reportes', {}, { timeout: 8000 })).toBeOnTheScreen();
    api.list.mockResolvedValue(page([OPEN]));
    await fireEvent.press(screen.getByText('Reintentar'));
    expect(await screen.findByTestId('report-r1')).toBeOnTheScreen();
  }, 15000);

  it('asks for the next page at the end of the list', async () => {
    api.list.mockImplementation(async (_status, pageNumber) =>
      pageNumber === 1 ? page([OPEN], 1, 21) : page([report({ id: 'r21' })], 2, 21),
    );
    await renderScreen();
    await screen.findByTestId('report-r1');
    await fireEvent(screen.getByTestId('assistant-reports-list'), 'onEndReached');
    await waitFor(() => expect(api.list).toHaveBeenCalledWith('open', 2));
    expect(await screen.findByTestId('report-r21')).toBeOnTheScreen();
  });

  it('without a company role nothing is asked; a 403 says the same', async () => {
    signIn(undefined);
    await renderScreen();
    expect(screen.getByText('Los reportes del asistente no están disponibles para tu rol')).toBeOnTheScreen();
    expect(api.list).not.toHaveBeenCalled();
  });

  it('a 403 shows the access message', async () => {
    api.list.mockRejectedValue(createApiError(403, { message: 'No autorizado.' }));
    await renderScreen();
    expect(await screen.findByText('Los reportes del asistente no están disponibles para tu rol')).toBeOnTheScreen();
  });
});
