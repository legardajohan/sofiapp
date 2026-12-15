import { describe, expect, it } from 'vitest';
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import type { Paginated } from '@sofiapp/shared/inbox';
import type { LeadDTO, LeadListItemDTO, PipelineDTO } from '@sofiapp/shared/leads';
import { createInboxApi } from './inbox.api.js';
import { createLeadsApi } from './leads.api.js';
import { applyLeadEvent, invalidateLeads } from './leads.hooks.js';
import { leadsKeys } from './leads.keys.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-14: leads and pipeline.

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

function lead(overrides: Partial<LeadDTO> = {}): LeadDTO {
  return {
    id: 'l1',
    nombre: 'Ana',
    telefono: '573001112233',
    correo: null,
    estado: 'pagado',
    semaforo: null,
    contacto: { id: 'c1', nombre: 'Ana', telefono: '573001112233' },
    responsable: null,
    origen: { conversacionId: 'c1', convertidoPor: null, convertidoAt: '2026-12-01T00:00:00.000Z' },
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('leads API (MOB-14)', () => {
  it('hits the existing routes; empty filters never travel and the tenant never does', async () => {
    const { transport, requests } = recordingTransport();
    const api = createLeadsApi(transport);
    await api.list({ page: 2, limit: 20, q: '  ana ', estado: 'nuevo', semaforo: '' });
    await api.get('l1');
    await api.create({ clienteId: 'c1', nombre: 'Ana', telefono: '573001112233' });
    await api.moveStage('l1', 'pagado');
    await api.setTrafficLight('l1', null);
    await api.trafficLightHistory('l1', 3);
    await api.remove('l1', 'spam');
    await api.pipeline({ asesor: 'u1', semaforo: undefined });
    await api.listTrafficLights();
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /leads?page=2&limit=20&q=ana&estado=nuevo',
      'GET /leads/l1',
      'POST /leads',
      'PATCH /leads/l1/stage',
      'PATCH /leads/l1/status',
      'GET /leads/l1/historial?page=3',
      'DELETE /leads/l1?motivo=spam',
      'GET /pipeline?asesor=u1',
      'GET /semaforos',
    ]);
    expect(requests[3]?.body).toEqual({ estado: 'pagado' });
    expect(requests[4]?.body).toEqual({ semaforo: null });
    expect(JSON.stringify(requests)).not.toContain('tenantId');
  });

  it('sends the conversation search', async () => {
    const { transport, requests } = recordingTransport();
    await createInboxApi(transport).listConversations({ filtro: 'todos', q: 'ana' });
    expect(requests[0]?.path).toBe('/conversations?filtro=todos&q=ana&page=1&limit=20');
  });
});

describe('applyLeadEvent / invalidateLeads', () => {
  it('writes the moved lead into its detail and marks lists and the board stale', () => {
    const qc = new QueryClient();
    const board: PipelineDTO = { columnas: [], limit: 20 };
    qc.setQueryData(leadsKeys.pipeline({}), board);
    qc.setQueryData(leadsKeys.pages({}), { pages: [], pageParams: [] });
    qc.setQueryData(leadsKeys.detail('l1'), lead({ estado: 'nuevo' }));

    applyLeadEvent(qc, { leadId: 'l1', de: 'nuevo', a: 'pagado', lead: lead() });

    expect(qc.getQueryData<LeadDTO>(leadsKeys.detail('l1'))?.estado).toBe('pagado');
    expect(qc.getQueryState(leadsKeys.pipeline({}))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(leadsKeys.pages({}))?.isInvalidated).toBe(true);
  });

  it('a change also refreshes the inbox and the lead history', () => {
    const qc = new QueryClient();
    qc.setQueryData(['conversations', { filtro: 'todos' }], { data: [] });
    qc.setQueryData(leadsKeys.historyPages('l1'), { pages: [], pageParams: [] });
    const stage: InfiniteData<Paginated<LeadListItemDTO>> = { pages: [], pageParams: [] };
    qc.setQueryData(leadsKeys.stage('nuevo', {}), stage);

    invalidateLeads(qc, 'l1');

    expect(qc.getQueryState(['conversations', { filtro: 'todos' }])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(leadsKeys.historyPages('l1'))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(leadsKeys.stage('nuevo', {}))?.isInvalidated).toBe(true);
  });
});
