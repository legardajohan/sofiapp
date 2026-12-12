import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { ContactCardDTO, ContactHistoryDTO } from '@sofiapp/shared/contacts';
import { AI_REQUEST_TIMEOUT_MS, createContactsApi } from './contacts.api.js';
import { isForbidden, onContactSaved, onNotesChanged } from './contacts.hooks.js';
import { contactKeys } from './contacts.keys.js';
import { createApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-12: contact card, AI extraction and summary, catalogs and notes.

function recordingTransport(): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return {} as T;
      },
    },
  };
}

function card(overrides: Partial<ContactCardDTO> = {}): ContactCardDTO {
  return {
    id: 'c1',
    nombre: 'Ana',
    telefono: '573001112233',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    nivelInteres: null,
    objecionPrincipal: null,
    rolContacto: null,
    tags: [],
    asesorId: null,
    ultimoMensajeAt: null,
    createdAt: '2026-12-01T00:00:00Z',
    leadId: null,
    correo: null,
    documento: null,
    atributos: [],
    puedeVerSensibles: true,
    ...overrides,
  };
}

describe('contacts API (MOB-12)', () => {
  it('hits the existing routes; the tenant never travels', async () => {
    const { transport, requests } = recordingTransport();
    const api = createContactsApi(transport, { timeZone: () => 'America/Bogota' });
    await api.getHistory('c1', { limit: 1 });
    await api.update('c1', { nombre: 'Ana' });
    await api.extract('c1');
    await api.confirmExtraction('c1', ['correo']);
    await api.generateSummary('c1');
    await api.listNotes('c1');
    await api.createNote('c1', { texto: 'Llamar', pendiente: true, programadoDia: '2026-12-13' });
    await api.updateNote('c1', 'n1', { programadoHora: null });
    await api.deleteNote('c1', 'n1');
    await api.getOptions();
    await api.getFields();
    await api.getFields(true);
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /clientes/c1/history?limit=1',
      'PATCH /clientes/c1',
      'POST /clientes/c1/extract',
      'POST /clientes/c1/extract/confirm',
      'POST /conversations/c1/summary',
      'GET /clientes/c1/notas?page=1&limit=20',
      'POST /clientes/c1/notas',
      'PATCH /clientes/c1/notas/n1',
      'DELETE /clientes/c1/notas/n1',
      'GET /opciones-contacto',
      'GET /campos-contacto',
      'GET /campos-contacto?incluirArchivados=true',
    ]);
    expect(requests[3]?.body).toEqual({ campos: ['correo'] });
    for (const r of requests) expect(JSON.stringify(r.body ?? {})).not.toContain('tenant');
  });

  it('waits longer only for the two AI calls', async () => {
    const { transport, requests } = recordingTransport();
    const api = createContactsApi(transport);
    await api.extract('c1');
    await api.generateSummary('c1');
    await api.confirmExtraction('c1', ['nombreCompleto']);
    expect(requests.map((r) => r.timeoutMs)).toEqual([AI_REQUEST_TIMEOUT_MS, AI_REQUEST_TIMEOUT_MS, undefined]);
  });

  it('sends the device time zone with every note write', async () => {
    const { transport, requests } = recordingTransport();
    const api = createContactsApi(transport, { timeZone: () => 'America/Bogota' });
    await api.createNote('c1', { texto: 'Hola', pendiente: false });
    await api.updateNote('c1', 'n1', { texto: 'Hola de nuevo' });
    expect(requests[0]?.body).toEqual({ texto: 'Hola', pendiente: false, tz: 'America/Bogota' });
    expect(requests[1]?.body).toEqual({ texto: 'Hola de nuevo', tz: 'America/Bogota' });
  });
});

describe('contact cache (MOB-12)', () => {
  it('writes the saved contact into every cached history and refreshes the inbox and overview', () => {
    const queryClient = new QueryClient();
    const history = { contacto: card(), resumen: null, datosExtraidos: null, mensajes: { data: [], page: 1, limit: 1, total: 4 } };
    queryClient.setQueryData<ContactHistoryDTO>(contactKeys.history('c1'), history);
    queryClient.setQueryData<ContactHistoryDTO>([...contactKeys.history('c1'), { limit: 1 }], history);
    queryClient.setQueryData(inboxKeys.overview('c1'), {});
    queryClient.setQueryData(inboxKeys.conversations({}), {});

    onContactSaved(queryClient, 'c1', card({ nombre: 'Ana María' }));

    for (const key of [contactKeys.history('c1'), [...contactKeys.history('c1'), { limit: 1 }]]) {
      expect(queryClient.getQueryData<ContactHistoryDTO>(key)?.contacto.nombre).toBe('Ana María');
    }
    expect(queryClient.getQueryState(inboxKeys.overview('c1'))?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(inboxKeys.conversations({}))?.isInvalidated).toBe(true);
  });

  it('a note change refreshes the notes, the pipeline column and the Organizer', () => {
    const queryClient = new QueryClient();
    for (const key of [contactKeys.notes('c1'), contactKeys.pending, contactKeys.organizer]) queryClient.setQueryData(key, {});
    onNotesChanged(queryClient, 'c1');
    for (const key of [contactKeys.notes('c1'), contactKeys.pending, contactKeys.organizer]) {
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    }
  });

  it('recognizes a 403 so the notes card can hide', () => {
    expect(isForbidden(createApiError(403, 'No'))).toBe(true);
    expect(isForbidden(createApiError(500, 'Error'))).toBe(false);
    expect(isForbidden(new Error('x'))).toBe(false);
  });
});
