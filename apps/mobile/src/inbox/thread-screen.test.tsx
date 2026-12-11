import { createApiError } from '@sofiapp/api-client';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { inboxApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { media, message, page } from './__fakes__/inbox-fixtures';
import { ThreadScreen } from './thread-screen';

// MOB-06 criteria 2 and 8: one bubble per type, read on open, expired media refreshes once.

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
  conversationActionsApi: { getAudioConfig: jest.fn(async () => ({ maxDuracionSegundos: 120, maxBytes: 16_000_000 })) },
}));

const api = jest.mocked(inboxApi);

const THREAD = [
  message({ id: 'text', texto: 'Hola, quiero información' }),
  message({ id: 'link', texto: 'Mira https://sofiapp.co', previewEnlace: { url: 'https://sofiapp.co', dominio: 'sofiapp.co' } }),
  message({ id: 'image', tipo: 'imagen', texto: null, media: media() }),
  message({ id: 'video', tipo: 'video', texto: null, media: media({ mimeType: 'video/mp4', duracionSegundos: 75 }) }),
  message({
    id: 'audio',
    tipo: 'audio',
    texto: null,
    media: media({ mimeType: 'audio/ogg', duracionSegundos: 9, esNotaDeVoz: true }),
  }),
  message({
    id: 'doc',
    tipo: 'documento',
    texto: null,
    media: media({ mimeType: 'application/pdf', nombreArchivo: 'cotizacion.pdf', tamanoBytes: 1_468_006 }),
  }),
  message({ id: 'pending', tipo: 'imagen', texto: null, media: media({ estado: 'pendiente', urlArchivo: null }) }),
  message({
    id: 'failed',
    tipo: 'documento',
    texto: null,
    media: media({ estado: 'fallida', urlArchivo: null, error: 'WhatsApp ya no tiene este archivo.' }),
  }),
  message({ id: 'other', tipo: 'otro', texto: null }),
  message({ id: 'sofi', direccion: 'outbound', sender: 'bot', texto: 'Con gusto te ayudo', status: 'read' }),
  message({
    id: 'campaign',
    direccion: 'outbound',
    sender: 'bot',
    origen: 'campana',
    campana: { id: 'k1', nombre: 'Diciembre' },
    tipo: 'plantilla',
    texto: null,
  }),
];

function renderThread(): Promise<unknown> {
  return render(
    <TestProviders client={testQueryClient()}>
      <ThreadScreen conversationId="c1" />
    </TestProviders>,
  );
}

describe('ThreadScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.markConversationRead.mockResolvedValue({} as never);
  });

  it('draws one bubble per type and marks the conversation as read', async () => {
    api.listMessages.mockResolvedValue(page(THREAD, THREAD.length, 50));
    await renderThread();

    expect(await screen.findByText('Hola, quiero información')).toBeTruthy();
    expect(screen.getByLabelText('Abrir enlace de sofiapp.co')).toBeTruthy();
    expect(screen.getByLabelText('Imagen recibido')).toBeTruthy();
    expect(screen.getByLabelText('Video recibido, 1:15')).toBeTruthy();
    expect(screen.getByLabelText('Reproducir nota de voz, 0:09')).toBeTruthy();
    expect(screen.getByLabelText('cotizacion.pdf, PDF, 1.4 MB')).toBeTruthy();
    expect(screen.getByText('Descargando imagen…')).toBeTruthy();
    expect(screen.getByText('WhatsApp ya no tiene este archivo.')).toBeTruthy();
    expect(screen.getByText('Mensaje sin contenido')).toBeTruthy();
    expect(screen.getByText('Sofi')).toBeTruthy();
    expect(screen.getByText('Campaña')).toBeTruthy();
    expect(screen.getByText('Plantilla enviada, contenido no disponible')).toBeTruthy();
    expect(api.markConversationRead).toHaveBeenCalledWith('c1');
  });

  it('asks for the newest page first, without a cursor', async () => {
    api.listMessages.mockResolvedValue(page([message()], 1, 50));
    await renderThread();
    await screen.findByText('Hola');
    expect(api.listMessages).toHaveBeenCalledWith('c1', {});
  });

  it('a file that fails to load refetches the thread once, even if several fail', async () => {
    const images = [
      message({ id: 'i1', tipo: 'imagen', texto: null, media: media() }),
      message({ id: 'i2', tipo: 'imagen', texto: null, media: media({ urlArchivo: '/media/m2?t=x' }) }),
    ];
    api.listMessages.mockResolvedValue(page(images, 2, 50));
    await renderThread();
    const [first, second] = await screen.findAllByTestId('expo-image');
    await fireEvent(first!, 'error');
    await fireEvent(second!, 'error');
    expect(api.listMessages).toHaveBeenCalledTimes(2);
  });

  it('a failure offers «Reintentar»; an empty thread says so', async () => {
    api.listMessages.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(page([], 0, 50));
    await renderThread();
    expect(await screen.findByText('No se pudieron cargar los mensajes')).toBeTruthy();
    await fireEvent.press(screen.getByText('Reintentar'));
    expect(await screen.findByText('Aún no hay mensajes')).toBeTruthy();
  });

  it('a conversation that is gone (404, e.g. from a push) says so and goes back to the inbox (MOB-08)', async () => {
    api.listMessages.mockRejectedValue(createApiError(404, { message: 'Conversación no encontrada.' }));
    await renderThread();
    expect(await screen.findByText('Esta conversación ya no está disponible')).toBeTruthy();
    expect(screen.queryByText('Conversación no encontrada.')).toBeNull();
    await fireEvent.press(screen.getByText('Ir a la bandeja'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('reading the conversation syncs the icon badge (MOB-08)', async () => {
    api.listMessages.mockResolvedValue(page([], 0, 50));
    await renderThread();
    await screen.findByText('Aún no hay mensajes');
    expect(api.unreadCount).toHaveBeenCalled();
  });

  it('a long press on one of Sofi’s answers opens the report sheet (MOB-07)', async () => {
    api.listMessages.mockResolvedValue(page(THREAD, THREAD.length, 50));
    await renderThread();

    await fireEvent(await screen.findByText('Hola, quiero información'), 'longPress');
    expect(screen.queryByText('Reportar respuesta de Sofi')).toBeNull();

    await fireEvent(await screen.findByText('Con gusto te ayudo'), 'longPress');
    expect(await screen.findByText('Reportar respuesta de Sofi')).toBeTruthy();
  });
});
