import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { ConversationDTO, ConversationOverviewDTO, Paginated } from '@sofiapp/shared/inbox';
import type { SendWindowStatusDTO } from '@sofiapp/shared/send-window';
import { createConversationActionsApi } from './conversation-actions.api.js';
import { patchCachedConversation, restoreSnapshot, withAiEnabled } from './conversation-actions.hooks.js';
import { createApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';
import { createSendWindowApi, reopeningFromError } from './sending-hours.api.js';
import { sendWindowClosed } from './sending-hours.hooks.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-11: Sofi on/off, overview, traffic light, media retry and the send window.

function recordingTransport(answer: unknown = {}): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return answer as T;
      },
    },
  };
}

function conversation(id: string, overrides: Partial<ConversationDTO> = {}): ConversationDTO {
  return {
    id,
    nombre: 'Ana',
    telefono: '+573001112233',
    canalOrigen: 'whatsapp',
    ultimoMensajeAt: null,
    preview: null,
    noLeidos: 0,
    asesorId: null,
    asignadoA: null,
    asignadoANombre: null,
    asignadoARol: null,
    iaHabilitada: false,
    ventana24hAbierta: true,
    estadoComercial: 'nuevo',
    tags: [],
    leadId: null,
    handoff: { at: '2026-12-12T10:00:00.000Z', motivo: 'explicit_request', condicion: null },
    ...overrides,
  };
}

function page(items: ConversationDTO[]): { pages: Paginated<ConversationDTO>[]; pageParams: number[] } {
  return { pages: [{ data: items, page: 1, limit: 20, total: items.length }], pageParams: [1] };
}

function overview(c: ConversationDTO): ConversationOverviewDTO {
  return { conversation: c, resumen: null, semaforoIA: null, permisos: { verResumen: true, generarResumen: true, verSensibles: true } };
}

describe('conversation actions API (MOB-11)', () => {
  it('hits the existing routes; the tenant never travels', async () => {
    const { transport, requests } = recordingTransport();
    const api = createConversationActionsApi(transport);
    await api.setAiEnabled('c1', true);
    await api.getOverview('c1');
    await api.applyTrafficLight('c1');
    await api.retryMedia('m1');
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'PATCH /conversations/c1/ia',
      'GET /conversations/c1/overview',
      'POST /conversations/c1/semaforo',
      'POST /media/m1/reintentar',
    ]);
    expect(requests[0]?.body).toEqual({ habilitada: true });
    expect(requests[2]?.body).toBeUndefined();
  });
});

describe('optimistic Sofi toggle (MOB-11 D4)', () => {
  it('turning Sofi on clears the handoff; turning it off keeps it', () => {
    expect(withAiEnabled(conversation('c1'), true)).toMatchObject({ iaHabilitada: true, handoff: null });
    expect(withAiEnabled(conversation('c1', { iaHabilitada: true }), false).handoff).not.toBeNull();
  });

  it('patches the overview and every list that has the conversation, and restores them', () => {
    const client = new QueryClient();
    const listKey = inboxKeys.conversations({ filtro: 'todos' });
    const otherKey = inboxKeys.conversations({ filtro: 'sofi' });
    client.setQueryData(listKey, page([conversation('c1'), conversation('c2')]));
    client.setQueryData(otherKey, page([conversation('c2')]));
    client.setQueryData(inboxKeys.unreadCount, { assignedUnread: 3 });
    client.setQueryData(inboxKeys.overview('c1'), overview(conversation('c1')));

    const snapshot = patchCachedConversation(client, 'c1', (c) => withAiEnabled(c, true));

    const list = client.getQueryData<ReturnType<typeof page>>(listKey);
    expect(list?.pages[0]?.data.map((c) => c.iaHabilitada)).toEqual([true, false]);
    expect(client.getQueryData<ConversationOverviewDTO>(inboxKeys.overview('c1'))?.conversation.iaHabilitada).toBe(true);
    // Untouched: a list without the conversation and the unread count living under the same root.
    expect(client.getQueryData(otherKey)).toEqual(page([conversation('c2')]));
    expect(client.getQueryData(inboxKeys.unreadCount)).toEqual({ assignedUnread: 3 });

    restoreSnapshot(client, snapshot);
    expect(client.getQueryData<ReturnType<typeof page>>(listKey)?.pages[0]?.data[0]?.iaHabilitada).toBe(false);
    expect(client.getQueryData<ConversationOverviewDTO>(inboxKeys.overview('c1'))?.conversation.handoff).not.toBeNull();
  });
});

describe('send window (MOB-11 D8)', () => {
  const status: SendWindowStatusDTO = {
    activo: true,
    zonaHoraria: 'America/Bogota',
    ahora: '2026-12-12T03:00:00.000Z',
    categorias: {
      asesor: { permitido: false, siguienteApertura: '2026-12-12T13:00:00.000Z', siguienteCierre: null },
      plantilla_manual: { permitido: true, siguienteApertura: null, siguienteCierre: null },
      ia: { permitido: true, siguienteApertura: null, siguienteCierre: null },
      flujo: { permitido: true, siguienteApertura: null, siguienteCierre: null },
      recordatorio: { permitido: true, siguienteApertura: null, siguienteCierre: null },
      campana: { permitido: true, siguienteApertura: null, siguienteCierre: null },
    },
  };

  it('reads the status route', async () => {
    const { transport, requests } = recordingTransport(status);
    await createSendWindowApi(transport).getStatus();
    expect(requests[0]).toMatchObject({ method: 'GET', path: '/send-window/status' });
  });

  it('is closed only when the policy is active and the category is not allowed', () => {
    expect(sendWindowClosed(status, 'asesor')).toEqual({
      closed: true,
      opening: '2026-12-12T13:00:00.000Z',
      timeZone: 'America/Bogota',
    });
    expect(sendWindowClosed(status, 'campana').closed).toBe(false);
    expect(sendWindowClosed({ ...status, activo: false }, 'asesor').closed).toBe(false);
  });

  it('counts as open while loading or after a failure', () => {
    expect(sendWindowClosed(undefined, 'asesor')).toEqual({ closed: false, opening: null, timeZone: undefined });
  });

  it('reads the next opening from a 423, null without one, undefined for other errors', () => {
    expect(reopeningFromError(createApiError(423, { message: 'x', siguienteApertura: '2026-12-12T13:00:00.000Z' }))).toBe(
      '2026-12-12T13:00:00.000Z',
    );
    expect(reopeningFromError(createApiError(423, { message: 'x' }))).toBeNull();
    expect(reopeningFromError(createApiError(422, { message: 'x' }))).toBeUndefined();
    expect(reopeningFromError(new Error('network'))).toBeUndefined();
  });
});
