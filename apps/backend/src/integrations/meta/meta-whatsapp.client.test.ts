/**
 * El cuerpo que se manda a Graph para la media saliente. Lo que importa de HU-OMNI-07: el audio
 * lleva `voice: true` cuando es nota de voz y **nunca** lleva `caption` (Meta responde 400).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { metaWhatsAppClient } from './meta-whatsapp.client.js';
import { logger } from '../../utils/logger.js';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(
    new Response(JSON.stringify({ messages: [{ id: 'wamid.X' }] }), { status: 200 }),
  );
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function cuerpoEnviado(): Record<string, unknown> {
  const init = fetchMock.mock.calls[0]?.[1] as { body: string };
  return JSON.parse(init.body) as Record<string, unknown>;
}

describe('metaWhatsAppClient.sendMedia — audio (HU-OMNI-07)', () => {
  it('una nota de voz sale como `type: audio` con `voice: true`', async () => {
    await metaWhatsAppClient.sendMedia('573001', 'audio', 'media-1', { esNotaDeVoz: true }, 'ph', 'tok');

    expect(cuerpoEnviado()).toMatchObject({ type: 'audio', audio: { id: 'media-1', voice: true } });
  });

  it('el caption se descarta en el audio aunque el llamador lo mande', async () => {
    await metaWhatsAppClient.sendMedia(
      '573001',
      'audio',
      'media-1',
      { caption: 'hola', filename: 'x.ogg', esNotaDeVoz: true },
      'ph',
      'tok',
    );

    const audio = cuerpoEnviado()['audio'] as Record<string, unknown>;
    expect(audio).not.toHaveProperty('caption');
    expect(audio).not.toHaveProperty('filename');
  });

  it('un audio que no es nota de voz no lleva el flag', async () => {
    await metaWhatsAppClient.sendMedia('573001', 'audio', 'media-1', {}, 'ph', 'tok');

    expect(cuerpoEnviado()['audio']).toEqual({ id: 'media-1' });
  });

  it('una imagen conserva su caption (no se rompe HU-OMNI-06)', async () => {
    await metaWhatsAppClient.sendMedia('573001', 'imagen', 'media-2', { caption: 'mira' }, 'ph', 'tok');

    expect(cuerpoEnviado()['image']).toEqual({ id: 'media-2', caption: 'mira' });
  });
});

describe('metaWhatsAppClient — Meta rejections', () => {
  const send = (): Promise<{ messageId: string }> =>
    metaWhatsAppClient.sendText('573001112233', 'hola', 'ph', 'tok');
  const reject = (status: number, body: string): void => {
    fetchMock.mockResolvedValue(new Response(body, { status }));
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports a 4xx as 422 with the Meta code and subcode, and logs both', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    reject(
      403,
      JSON.stringify({
        error: { message: '(#200) to 573001112233', code: 200, error_subcode: 33, fbtrace_id: 'T' },
      }),
    );

    await expect(send()).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringContaining('no tiene permiso'),
      details: { metaCode: 200, metaSubcode: 33 },
    });
    expect(warn).toHaveBeenCalledWith(
      'Meta rejected an outbound message',
      { status: 403, code: 200, subcode: 33, traceId: 'T', phoneNumberId: 'ph' },
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain('573001112233');
  });

  it('shows the code when the cause is not a known one', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    reject(400, JSON.stringify({ error: { code: 999 } }));

    await expect(send()).rejects.toMatchObject({
      statusCode: 422,
      message: 'Meta rechazó el mensaje (código 999).',
    });
  });

  it('keeps 502 for Meta outages, even when the body is not JSON', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    reject(503, '<html>');

    await expect(send()).rejects.toMatchObject({ statusCode: 502 });
  });
});
