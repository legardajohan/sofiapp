import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { contactKeys } from './contacts.keys.js';
import { createApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';
import { createOrganizerApi } from './organizer.api.js';
import { isAlreadyHandled, onPendingChanged } from './organizer.hooks.js';
import { organizerKeys } from './organizer.keys.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-13: the Organizer of pending tasks.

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

describe('organizer API (MOB-13)', () => {
  it('hits the existing routes plus the detail; the tenant never travels', async () => {
    const { transport, requests } = recordingTransport();
    const api = createOrganizerApi(transport, { timeZone: () => 'America/Bogota' });
    await api.getPreference();
    await api.setPreference(false);
    await api.list('vencido', { desde: '2026-12-01', responsableId: 'u1' }, 2);
    await api.counts({});
    await api.active();
    await api.get('n1');
    await api.history('n1');
    await api.activity({ clienteId: 'c1' }, 1);
    await api.close('n1', { motivoKeys: ['venta'], motivoIds: [], tagIds: [], version: 'v' });
    await api.postpone('n1', { motivo: 'Pidió más tiempo', nuevoDia: '2026-12-15', nuevaHora: '09:00', tagIds: [], version: 'v' });
    await api.reopen('n1');
    await api.listCloseReasons();
    await api.createCloseReason('Reagendado');
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /organizador/preferencias',
      'PUT /organizador/preferencias',
      'GET /organizador/pendientes?estado=vencido&desde=2026-12-01&responsableId=u1&page=2&limit=20',
      'GET /organizador/conteos',
      'GET /organizador/activos',
      'GET /organizador/pendientes/n1',
      'GET /organizador/pendientes/n1/historial',
      'GET /organizador/historial?clienteId=c1&page=1&limit=20',
      'POST /organizador/pendientes/n1/cerrar',
      'POST /organizador/pendientes/n1/posponer',
      'POST /pendientes/n1/reabrir',
      'GET /organizador/motivos-cierre',
      'POST /organizador/motivos-cierre',
    ]);
    expect(requests[1]?.body).toEqual({ activo: false });
    for (const r of requests) expect(JSON.stringify(r.body ?? {})).not.toContain('tenant');
  });

  it('postponing sends the device zone with the wall-clock day and time', async () => {
    const { transport, requests } = recordingTransport();
    const api = createOrganizerApi(transport, { timeZone: () => 'America/Bogota' });
    await api.postpone('n1', { motivo: 'm', nuevoDia: '2026-12-15', nuevaHora: '09:00', tagIds: [], version: null });
    expect(requests[0]?.body).toEqual({
      motivo: 'm',
      nuevoDia: '2026-12-15',
      nuevaHora: '09:00',
      tagIds: [],
      version: null,
      tz: 'America/Bogota',
    });
  });
});

describe('organizer cache (MOB-13)', () => {
  it('keeps the keys the web used, under one root', () => {
    expect(organizerKeys.root).toEqual(['organizador']);
    expect(organizerKeys.active).toEqual(['organizador', 'activos']);
    expect(organizerKeys.preference).toEqual(['organizador', 'preferencia']);
    expect(organizerKeys.pending).toEqual(contactKeys.pending);
    expect(organizerKeys.root).toEqual(contactKeys.organizer);
  });

  it('a handled pending task refreshes the Organizer, the pipeline, the notes and the inbox', () => {
    const queryClient = new QueryClient();
    const keys = [organizerKeys.active, organizerKeys.pending, contactKeys.notes('c1'), inboxKeys.conversations({})];
    for (const key of keys) queryClient.setQueryData(key, {});
    onPendingChanged(queryClient, 'c1');
    for (const key of keys) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('recognizes a 409 as «already handled»', () => {
    expect(isAlreadyHandled(createApiError(409, { message: 'Este pendiente ya fue gestionado.' }))).toBe(true);
    expect(isAlreadyHandled(createApiError(400, 'No'))).toBe(false);
    expect(isAlreadyHandled(new Error('x'))).toBe(false);
  });
});
