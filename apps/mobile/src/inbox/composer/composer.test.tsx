import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createApiError } from '@sofiapp/api-client';
import { onlineManager } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { conversationActionsApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { message } from '../__fakes__/inbox-fixtures';
import { Composer } from './composer';
import { PendingBubble } from './pending-bubble';
import { flushQueue } from './send-runner';
import { useSendQueue } from './send-queue.store';

// MOB-07 criteria 1, 3, 6 and 7: sending shows at once, the key survives retries, a closed window
// only offers templates, files are checked before uploading, and offline sends wait for the network.

jest.mock('@/lib/api', () => ({
  inboxApi: {},
  conversationActionsApi: {
    sendText: jest.fn(),
    sendMedia: jest.fn(),
    sendAudio: jest.fn(),
    sendTemplate: jest.fn(),
    listApprovedTemplates: jest.fn(),
    getAudioConfig: jest.fn(async () => ({ maxDuracionSegundos: 120, maxBytes: 16_000_000 })),
  },
}));

const api = jest.mocked(conversationActionsApi);

function Thread({ windowOpen = true }: { windowOpen?: boolean }): React.ReactElement {
  const items = useSendQueue((s) => s.items);
  return (
    <>
      {items.map((item) => (
        <PendingBubble key={item.localId} item={item} />
      ))}
      <Composer conversationId="c1" blocked={windowOpen ? null : 'window24h'} />
    </>
  );
}

function renderComposer(windowOpen = true): Promise<unknown> {
  return render(
    <TestProviders client={testQueryClient()}>
      <Thread windowOpen={windowOpen} />
    </TestProviders>,
  );
}

async function typeAndSend(text: string): Promise<void> {
  await fireEvent.changeText(screen.getByLabelText('Mensaje'), text);
  await fireEvent.press(screen.getByLabelText('Enviar'));
}

describe('Composer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSendQueue.setState({ items: [] });
    onlineManager.setOnline(true);
  });

  it('sends text with an Idempotency-Key and clears the field', async () => {
    api.sendText.mockResolvedValue(message({ id: 'm1', direccion: 'outbound', sender: 'agent', texto: 'Hola' }));
    await renderComposer();

    await typeAndSend('  Hola  ');

    expect(api.sendText).toHaveBeenCalledWith('c1', 'Hola', expect.objectContaining({ idempotencyKey: expect.any(String) }));
    expect(screen.getByLabelText('Mensaje').props.value).toBe('');
    await waitFor(() => expect(useSendQueue.getState().items).toHaveLength(0));
  });

  it('shows "sending" until the API answers', async () => {
    let answer: (m: ReturnType<typeof message>) => void = () => undefined;
    api.sendText.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await renderComposer();

    await typeAndSend('Hola');
    expect(screen.getByText('Enviando…')).toBeTruthy();

    await act(async () => answer(message({ id: 'm1', direccion: 'outbound', texto: 'Hola' })));
    expect(screen.queryByText('Enviando…')).toBeNull();
  });

  it('queues offline and sends with the same key when the network returns', async () => {
    api.sendText.mockResolvedValue(message({ id: 'm1', direccion: 'outbound', texto: 'Hola' }));
    onlineManager.setOnline(false);
    await renderComposer();

    await typeAndSend('Hola');
    expect(api.sendText).not.toHaveBeenCalled();
    expect(screen.getByText('Sin conexión: se enviará al volver la red')).toBeTruthy();
    const key = useSendQueue.getState().items[0]?.idempotencyKey;

    onlineManager.setOnline(true);
    await act(async () => flushQueue());
    expect(api.sendText).toHaveBeenCalledWith('c1', 'Hola', expect.objectContaining({ idempotencyKey: key }));
  });

  it('retries a refused send with the same key', async () => {
    api.sendText
      .mockRejectedValueOnce(createApiError(422, { message: 'La ventana de 24 horas está cerrada.' }))
      .mockResolvedValueOnce(message({ id: 'm1', direccion: 'outbound', texto: 'Hola' }));
    await renderComposer();

    await typeAndSend('Hola');
    expect(await screen.findByText('La ventana de 24 horas está cerrada.')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Reintentar el envío'));
    const [first, second] = api.sendText.mock.calls;
    expect(second?.[2]?.idempotencyKey).toBe(first?.[2]?.idempotencyKey);
    await waitFor(() => expect(useSendQueue.getState().items).toHaveLength(0));
  });

  it('with the window closed offers only templates, and sends one with its variables', async () => {
    api.listApprovedTemplates.mockResolvedValue([
      {
        id: 't1',
        name: 'retomar_contacto',
        language: 'es',
        cuerpo: 'Hola {{1}}, ¿seguimos con tu inscripción?',
        parametrosBody: 1,
        cabecera: 'NINGUNA',
        imagen: null,
        obsoleta: false,
      },
    ]);
    api.sendTemplate.mockResolvedValue({ id: 'm9', status: 'sent' });
    await renderComposer(false);

    expect(screen.queryByLabelText('Mensaje')).toBeNull();
    await fireEvent.press(screen.getByText('Enviar plantilla'));
    await fireEvent.press(await screen.findByLabelText('Retomar contacto'));

    const send = screen.getAllByText('Enviar plantilla').at(-1)!;
    // With an empty variable the button stays disabled.
    await fireEvent.press(send);
    expect(api.sendTemplate).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByPlaceholderText('Escribe el valor'), 'Laura');
    expect(screen.getByText('Hola Laura, ¿seguimos con tu inscripción?')).toBeTruthy();
    await fireEvent.press(send);

    await waitFor(() => expect(api.sendTemplate).toHaveBeenCalled());
    expect(api.sendTemplate).toHaveBeenCalledWith(
      { clienteId: 'c1', templateId: 't1', parametros: ['Laura'] },
      expect.objectContaining({ idempotencyKey: expect.any(String) }),
    );
  });

  it('shows templates as cards: readable name, category, preview without marks, samples folded (MOB-20)', async () => {
    const base = { language: 'es', parametrosBody: 0, cabecera: 'NINGUNA' as const, imagen: null, obsoleta: false };
    api.listApprovedTemplates.mockResolvedValue([
      { ...base, id: 't1', name: 'promocion_octubre', category: 'MARKETING', cuerpo: '**Solo hoy** 20% para {{1}}', parametrosBody: 1 },
      { ...base, id: 't2', name: 'hello_world', language: 'en_US', category: 'UTILITY', cuerpo: 'Hello World' },
    ]);
    await renderComposer(false);
    await fireEvent.press(screen.getByText('Enviar plantilla'));

    expect(await screen.findByLabelText('Promocion octubre, Promoción')).toBeTruthy();
    expect(screen.getByText('Promoción')).toBeTruthy();
    expect(screen.queryByText(/\*\*/)).toBeNull();
    expect(screen.getByText(/Variable 1/)).toBeTruthy();
    // Meta's sample waits folded at the end.
    expect(screen.getByText('Ejemplos de Meta (1)')).toBeTruthy();
    expect(screen.queryByText('Hello world')).toBeNull();
    await fireEvent.press(screen.getByTestId('template-samples'));
    expect(screen.getByText('Hello world')).toBeTruthy();
    expect(screen.getByText('Inglés')).toBeTruthy();
  });

  it('records and sends a voice note as AAC', async () => {
    api.sendAudio.mockResolvedValue(message({ id: 'm2', direccion: 'outbound', tipo: 'audio' }));
    await renderComposer();

    await fireEvent.press(screen.getByLabelText('Grabar nota de voz'));
    await fireEvent.press(await screen.findByLabelText('Enviar nota de voz'));

    await waitFor(() => expect(api.sendAudio).toHaveBeenCalled());
    expect(api.sendAudio).toHaveBeenCalledWith(
      'c1',
      { uri: 'file:///cache/voice.m4a', name: 'nota-de-voz.m4a', type: 'audio/mp4' },
      4,
      expect.objectContaining({ idempotencyKey: expect.any(String) }),
    );
  });

  it('warns before uploading a file over the limit', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///big.mp4', fileName: 'big.mp4', mimeType: 'video/mp4', fileSize: 20 * 1024 * 1024, width: 1, height: 1 }],
    } as ImagePicker.ImagePickerResult);
    await renderComposer();

    await fireEvent.press(screen.getByLabelText('Adjuntar archivo'));
    await fireEvent.press(screen.getByLabelText('Fotos y videos'));

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith('No se puede enviar este archivo', expect.stringMatching(/^El archivo pesa .+ y el máximo es .+\.$/));
    expect(api.sendMedia).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('attaches a valid photo and sends it with its caption', async () => {
    api.sendMedia.mockResolvedValue(message({ id: 'm3', direccion: 'outbound', tipo: 'imagen' }));
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.jpg', fileName: 'photo.jpg', mimeType: 'image/jpeg', fileSize: 1024, width: 1, height: 1 }],
    } as ImagePicker.ImagePickerResult);
    await renderComposer();

    await fireEvent.press(screen.getByLabelText('Adjuntar archivo'));
    await fireEvent.press(screen.getByLabelText('Fotos y videos'));
    expect(await screen.findByText('photo.jpg')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Pie de foto'), 'Mira');
    await fireEvent.press(screen.getByLabelText('Enviar'));

    expect(api.sendMedia).toHaveBeenCalledWith(
      'c1',
      { uri: 'file:///photo.jpg', name: 'photo.jpg', type: 'image/jpeg', size: 1024 },
      'Mira',
      expect.objectContaining({ idempotencyKey: expect.any(String) }),
    );
  });
});
