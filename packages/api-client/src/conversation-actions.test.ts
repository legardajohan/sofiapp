import { describe, expect, it } from 'vitest';
import type { MessageDTO, Paginated } from '@sofiapp/shared/inbox';
import { createBearerTransport, type TokenStore } from './bearer.transport.js';
import { createConversationActionsApi, UPLOAD_TIMEOUT_MS } from './conversation-actions.api.js';
import { appendMessage, type ThreadData } from './inbox.realtime.js';
import { fakeFetch } from './test-helpers.js';
import { isMultipartBody, type HttpRequest, type HttpTransport } from './transport.js';
import { createXhrUpload, type XhrLike } from './xhr-upload.js';

// MOB-07: sends with Idempotency-Key, multipart uploads with progress, and the cache helper.

function recordingTransport(answer: (req: HttpRequest) => unknown = () => undefined): {
  transport: HttpTransport;
  requests: HttpRequest[];
} {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return answer(req) as T;
      },
    },
  };
}

function message(id: string): MessageDTO {
  return {
    id,
    direccion: 'outbound',
    sender: 'agent',
    tipo: 'texto',
    texto: id,
    media: null,
    previewEnlace: null,
    attachmentUrl: null,
    status: 'sent',
    origen: null,
    campana: null,
    plantilla: null,
    createdAt: '2026-12-11T10:00:00.000Z',
  };
}

const KEY = '0b7f6c1e-3f7a-4c41-9a39-2a8f7f1f9c11';

describe('createConversationActionsApi', () => {
  it('sends text with the Idempotency-Key header, and none without a key', async () => {
    const { transport, requests } = recordingTransport();
    const api = createConversationActionsApi(transport);
    await api.sendText('c1', 'Hola', { idempotencyKey: KEY });
    await api.sendText('c1', 'Hola');
    expect(requests[0]).toMatchObject({
      method: 'POST',
      path: '/conversations/c1/messages',
      body: { texto: 'Hola' },
      headers: { 'Idempotency-Key': KEY },
    });
    expect(requests[1]?.headers).toBeUndefined();
  });

  it('uploads media and voice notes as multipart, with the long timeout and the progress callback', async () => {
    const { transport, requests } = recordingTransport();
    const api = createConversationActionsApi(transport);
    const onUploadProgress = (): void => undefined;
    const file = { uri: 'file:///photo.jpg', name: 'photo.jpg', type: 'image/jpeg' };
    await api.sendMedia('c1', file, 'Mira', { idempotencyKey: KEY, onUploadProgress });
    await api.sendAudio('c1', { uri: 'file:///voice.m4a', name: 'voice.m4a', type: 'audio/mp4' }, 4.4);

    expect(requests[0]?.path).toBe('/conversations/c1/messages/media');
    expect(isMultipartBody(requests[0]?.body)).toBe(true);
    expect(requests[0]?.timeoutMs).toBe(UPLOAD_TIMEOUT_MS);
    expect(requests[0]?.onUploadProgress).toBe(onUploadProgress);
    expect(requests[0]?.headers).toEqual({ 'Idempotency-Key': KEY });
    const audioForm = requests[1]?.body as FormData;
    expect(requests[1]?.path).toBe('/conversations/c1/messages/audio');
    expect(audioForm.get('duracionSegundos')).toBe('4');
  });

  it('keeps only the templates that can be sent, and only active stages in order', async () => {
    const { transport } = recordingTransport((req) => {
      if (req.path.startsWith('/templates')) {
        return {
          data: [
            { id: 't1', obsoleta: false, cabecera: 'NINGUNA' },
            { id: 't2', obsoleta: true, cabecera: 'TEXT' },
            { id: 't3', obsoleta: false, cabecera: 'VIDEO' },
            { id: 't4', obsoleta: false, cabecera: 'IMAGE' },
          ],
        };
      }
      return [
        { key: 'b', activo: true, orden: 2 },
        { key: 'x', activo: false, orden: 0 },
        { key: 'a', activo: true, orden: 1 },
      ];
    });
    const api = createConversationActionsApi(transport);
    expect((await api.listApprovedTemplates()).map((t) => t.id)).toEqual(['t1', 't4']);
    expect((await api.listStages()).map((s) => s.key)).toEqual(['a', 'b']);
  });

  it('reports a message and changes a lead stage on their endpoints', async () => {
    const { transport, requests } = recordingTransport();
    const api = createConversationActionsApi(transport);
    await api.reportMessage('m1', { reason: 'offensive' });
    await api.updateLeadStage('l1', 'en_gestion');
    expect(requests[0]).toMatchObject({ method: 'POST', path: '/messages/m1/report', body: { reason: 'offensive' } });
    expect(requests[1]).toMatchObject({ method: 'PATCH', path: '/leads/l1/stage', body: { estado: 'en_gestion' } });
  });
});

describe('transport with multipart and extra headers', () => {
  const tokenStore: TokenStore = {
    getAccessToken: () => 'access',
    getRefreshToken: async () => 'refresh',
    setTokens: async () => undefined,
    clear: async () => undefined,
  };

  it('passes FormData as is, without a JSON Content-Type, and adds the extra headers', async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 201, body: { id: 'm1' } }));
    const transport = createBearerTransport({ baseUrl: 'https://api.test/api', fetch, tokenStore });
    const form = new FormData();
    form.append('texto', 'hola');
    await transport.request({ method: 'POST', path: '/x', body: form, headers: { 'Idempotency-Key': KEY } });
    expect(calls[0]?.init.body).toBe(form);
    expect(calls[0]?.init.headers['Content-Type']).toBeUndefined();
    expect(calls[0]?.init.headers['Idempotency-Key']).toBe(KEY);
    expect(calls[0]?.init.headers['Authorization']).toBe('Bearer access');
  });

  it('uses the injected upload for progress, and maps its timeout to an ApiError', async () => {
    const progress: number[] = [];
    const xhrs: FakeXhr[] = [];
    const upload = createXhrUpload(() => {
      const xhr = new FakeXhr();
      xhrs.push(xhr);
      return xhr;
    });
    const { fetch, calls } = fakeFetch(() => ({ status: 200 }));
    const transport = createBearerTransport({ baseUrl: 'https://api.test/api', fetch, tokenStore, upload });

    const pending = transport.request<{ id: string }>({
      method: 'POST',
      path: '/up',
      body: new FormData(),
      onUploadProgress: (p) => progress.push(p),
    });
    await Promise.resolve();
    const xhr = xhrs[0] as FakeXhr;
    expect(xhr.headers['Authorization']).toBe('Bearer access');
    xhr.upload.onprogress?.({ loaded: 50, total: 100, lengthComputable: true });
    xhr.answer(201, { id: 'm1' });
    await expect(pending).resolves.toEqual({ id: 'm1' });
    expect(progress).toEqual([50]);
    expect(calls).toHaveLength(0);

    const timingOut = transport.request({ method: 'POST', path: '/up', body: new FormData(), onUploadProgress: () => undefined });
    await Promise.resolve();
    (xhrs[1] as FakeXhr).ontimeout?.();
    await expect(timingOut).rejects.toMatchObject({ status: 0 });
  });
});

describe('appendMessage', () => {
  function thread(ids: string[]): ThreadData {
    const page: Paginated<MessageDTO> = { data: ids.map(message), page: 1, limit: 50, total: ids.length };
    return { pages: [page], pageParams: [null] };
  }

  it('adds the message to the newest page once', () => {
    const next = appendMessage(thread(['a']), message('b'));
    expect(next?.pages[0]?.data.map((m) => m.id)).toEqual(['a', 'b']);
    expect(appendMessage(next, message('b'))).toBe(next);
  });

  it('leaves an unloaded thread alone', () => {
    expect(appendMessage(undefined, message('b'))).toBeUndefined();
  });
});

class FakeXhr implements XhrLike {
  headers: Record<string, string> = {};
  timeout = 0;
  withCredentials = false;
  status = 0;
  responseText = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  readonly upload: XhrLike['upload'] = { onprogress: null };
  open(): void {}
  setRequestHeader(name: string, value: string): void {
    this.headers[name] = value;
  }
  send(): void {}
  answer(status: number, body: unknown): void {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
}
