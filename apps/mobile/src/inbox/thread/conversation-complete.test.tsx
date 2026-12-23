import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import type { AiTrafficLightDTO, ConversationDTO, ConversationOverviewDTO } from '@sofiapp/shared/inbox';
import type { SendWindowStatusDTO } from '@sofiapp/shared/send-window';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { conversationActionsApi, inboxApi, sendWindowApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { conversation, media, message, page } from '../__fakes__/inbox-fixtures';
import { ThreadScreen } from '../thread-screen';

// MOB-11 criteria 1, 3, 5–8: Sofi on/off with confirmation and rollback, the intent strip, the
// handoff and send-window notices, the header from the overview and «Reintentar» on failed media.

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/api', () => ({
  inboxApi: {
    listConversations: jest.fn(),
    listMessages: jest.fn(),
    markConversationRead: jest.fn(),
    unreadCount: jest.fn(async () => ({ assignedUnread: 0 })),
    listTags: jest.fn(),
    listTenantUsers: jest.fn(),
  },
  conversationActionsApi: {
    getAudioConfig: jest.fn(async () => ({ maxDuracionSegundos: 120, maxBytes: 16_000_000 })),
    getOverview: jest.fn(),
    setAiEnabled: jest.fn(),
    applyTrafficLight: jest.fn(),
    retryMedia: jest.fn(),
  },
  sendWindowApi: { getStatus: jest.fn() },
}));

const inbox = jest.mocked(inboxApi);
const actions = jest.mocked(conversationActionsApi);
const sendWindow = jest.mocked(sendWindowApi);

const TAG = { id: 't1', nombre: 'Caliente', color: '#ef4444', semaforo: 'rojo' as const };

function trafficLight(overrides: Partial<AiTrafficLightDTO> = {}): AiTrafficLightDTO {
  return {
    slug: 'rojo',
    confianza: 0.82,
    motivo: 'Preguntó por precios y fechas de inicio',
    nivelInteres: 'caliente',
    objecion: null,
    at: '2026-12-12T15:00:00.000Z',
    aplicado: null,
    tag: TAG,
    pendiente: true,
    ...overrides,
  };
}

function overview(c: ConversationDTO, semaforoIA: AiTrafficLightDTO | null = null): ConversationOverviewDTO {
  return { conversation: c, resumen: null, semaforoIA, permisos: { verResumen: true, generarResumen: true, verSensibles: true } };
}

function status(open: boolean): SendWindowStatusDTO {
  const allowed = { permitido: true, siguienteApertura: null, siguienteCierre: null };
  return {
    activo: true,
    zonaHoraria: 'America/Bogota',
    ahora: '2026-12-12T03:00:00.000Z',
    categorias: {
      asesor: open ? allowed : { permitido: false, siguienteApertura: '2026-12-12T13:00:00.000Z', siguienteCierre: null },
      plantilla_manual: allowed,
      ia: allowed,
      flujo: allowed,
      recordatorio: allowed,
      campana: allowed,
    },
  };
}

function renderThread(): Promise<unknown> {
  return render(
    <TestProviders client={testQueryClient()}>
      <ThreadScreen conversationId="c1" />
      <PortalHost />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  inbox.markConversationRead.mockResolvedValue({} as never);
  inbox.listMessages.mockResolvedValue(page([message({ id: 'm1', texto: 'Hola' })]));
  actions.getOverview.mockResolvedValue(overview(conversation()));
  sendWindow.getStatus.mockResolvedValue(status(true));
});

describe('header from the overview (D6)', () => {
  it('shows the contact even when the conversation is not in the cached inbox', async () => {
    await renderThread();
    expect(await screen.findByText('Laura Gómez')).toBeTruthy();
    expect(actions.getOverview).toHaveBeenCalledWith('c1');
  });
});

describe('Sofi toggle (criteria 1 and 3)', () => {
  it('shows the state, asks first, and «Cancelar» changes nothing', async () => {
    await renderThread();
    const toggle = await screen.findByLabelText('Sofi activa');
    expect(toggle.props.accessibilityState).toMatchObject({ checked: true });

    await fireEvent.press(toggle);
    expect(await screen.findByText('¿Apagar a Sofi en esta conversación?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Cancelar'));

    expect(actions.setAiEnabled).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Sofi activa')).toBeTruthy();
  });

  it('confirming turns it off at once', async () => {
    let resolve: (c: ConversationDTO) => void = () => undefined;
    actions.setAiEnabled.mockImplementation(() => new Promise((r) => (resolve = r)));
    await renderThread();

    await fireEvent.press(await screen.findByLabelText('Sofi activa'));
    await fireEvent.press(await screen.findByText('Apagar a Sofi'));

    // Optimistic: the header changes before the API answers.
    expect(await screen.findByLabelText('Sofi apagada')).toBeTruthy();
    expect(actions.setAiEnabled).toHaveBeenCalledWith('c1', false);
    resolve(conversation({ iaHabilitada: false }));
  });

  it('a refusal puts the switch back and says why', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    actions.setAiEnabled.mockRejectedValue(createApiError(403, { message: 'No tienes permiso para esta acción.' }));
    await renderThread();

    await fireEvent.press(await screen.findByLabelText('Sofi activa'));
    await fireEvent.press(await screen.findByText('Apagar a Sofi'));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('No se pudo apagar a Sofi', 'No tienes permiso para esta acción.'));
    expect(await screen.findByLabelText('Sofi activa')).toBeTruthy();
  });
});

describe('intent strip (criterion 5)', () => {
  it('is not drawn without a classification, nor when its tag was deleted', async () => {
    actions.getOverview.mockResolvedValue(overview(conversation(), trafficLight({ tag: null })));
    await renderThread();
    await screen.findByText('Laura Gómez');
    expect(screen.queryByText('Preguntó por precios y fechas de inicio')).toBeNull();
  });

  it('a pending suggestion offers «Aplicar»; applying shows the time', async () => {
    actions.getOverview.mockResolvedValue(overview(conversation(), trafficLight()));
    actions.applyTrafficLight.mockResolvedValue(
      overview(conversation(), trafficLight({ pendiente: false, aplicado: 'rojo' })),
    );
    await renderThread();

    expect(await screen.findByText('Preguntó por precios y fechas de inicio')).toBeTruthy();
    expect(screen.getByText('Caliente')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Aplicar la etiqueta Caliente'));

    expect(actions.applyTrafficLight).toHaveBeenCalledWith('c1');
    await waitFor(() => expect(screen.queryByLabelText('Aplicar la etiqueta Caliente')).toBeNull());
  });

  // MOB-20 D1. Jest has no text layout: the measuring copy reports its lines by hand.
  const reportLines = async (count: number): Promise<void> => {
    const measure = screen.getByTestId('intent-measure', { includeHiddenElements: true });
    await fireEvent(measure, 'textLayout', { nativeEvent: { lines: Array.from({ length: count }, () => ({})) } });
  };

  it('a reason that fits in one line is not tappable', async () => {
    actions.getOverview.mockResolvedValue(overview(conversation(), trafficLight({ pendiente: false })));
    await renderThread();
    await screen.findByText('Preguntó por precios y fechas de inicio');
    await reportLines(1);
    expect(screen.getByTestId('intent-strip')).toBeDisabled();
  });

  it('a long reason expands on tap and folds back', async () => {
    actions.getOverview.mockResolvedValue(overview(conversation(), trafficLight({ pendiente: false })));
    await renderThread();
    await screen.findByText('Preguntó por precios y fechas de inicio');
    await reportLines(3);

    const strip = screen.getByTestId('intent-strip');
    expect(strip).toBeCollapsed();
    await fireEvent.press(strip);
    expect(screen.getByTestId('intent-strip')).toBeExpanded();
    expect(screen.getByTestId('intent-full', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(screen.getByTestId('intent-strip'));
    expect(screen.getByTestId('intent-strip')).toBeCollapsed();
    expect(screen.queryByTestId('intent-full', { includeHiddenElements: true })).toBeNull();
  });

  it('a 409 shows the server message', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    actions.getOverview.mockResolvedValue(overview(conversation(), trafficLight()));
    actions.applyTrafficLight.mockRejectedValue(createApiError(409, { message: 'La etiqueta sugerida ya no existe.' }));
    await renderThread();

    await fireEvent.press(await screen.findByLabelText('Aplicar la etiqueta Caliente'));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('No se pudo aplicar el semáforo', 'La etiqueta sugerida ya no existe.'),
    );
  });
});

describe('notices (criteria 6 and 7)', () => {
  it('names the admin condition that fired the handoff, or the built-in reason', async () => {
    actions.getOverview.mockResolvedValue(
      overview(
        conversation({
          iaHabilitada: false,
          handoff: { at: '2026-12-12T15:00:00.000Z', motivo: 'custom', condicion: { key: 'k', nombre: 'Facturación' } },
        }),
      ),
    );
    await renderThread();
    expect(await screen.findByText(/Sofi te pasó esta conversación · facturación/)).toBeTruthy();
  });

  it('uses the reason label without a condition', async () => {
    actions.getOverview.mockResolvedValue(
      overview(conversation({ iaHabilitada: false, handoff: { at: '2026-12-12T15:00:00.000Z', motivo: 'explicit_request', condicion: null } })),
    );
    await renderThread();
    expect(await screen.findByText(/pidió hablar con una persona/)).toBeTruthy();
  });

  it('outside sending hours it warns, says when it reopens and blocks the composer', async () => {
    sendWindow.getStatus.mockResolvedValue(status(false));
    await renderThread();

    expect(await screen.findByText(/Fuera del horario de envío de tu empresa\. Podrás enviar/)).toBeTruthy();
    expect(screen.getByText('Fuera del horario de envío')).toBeTruthy();
    expect(screen.queryByLabelText('Mensaje')).toBeNull();
  });

  it('if the status cannot be read, the composer stays open (the API decides)', async () => {
    sendWindow.getStatus.mockRejectedValue(createApiError(0, undefined));
    await renderThread();
    await screen.findByText('Laura Gómez');
    expect(screen.getByLabelText('Mensaje')).toBeTruthy();
    expect(screen.queryByText(/Fuera del horario de envío/)).toBeNull();
  });
});

describe('failed media (criterion 8)', () => {
  it('«Reintentar» asks the API again for that message', async () => {
    let resolve: () => void = () => undefined;
    actions.retryMedia.mockImplementation(() => new Promise<void>((r) => (resolve = r)));
    inbox.listMessages.mockResolvedValue(
      page([
        message({
          id: 'failed',
          tipo: 'imagen',
          texto: null,
          media: media({ estado: 'fallida', urlArchivo: null, error: 'El enlace de Meta expiró.' }),
        }),
      ]),
    );
    await renderThread();

    await fireEvent.press(await screen.findByLabelText('Reintentar la descarga del archivo'));
    expect(actions.retryMedia).toHaveBeenCalledWith('failed');
    expect(await screen.findByText('Reintentando…')).toBeTruthy();
    resolve();
  });
});
