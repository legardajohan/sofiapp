import { describe, expect, it } from 'vitest';
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import type { CampaignDetailDTO, CampaignDTO, CampaignPage } from '@sofiapp/shared/campaigns';
import { createCampaignsApi, scheduleOpeningFromError } from './campaigns.api.js';
import { applyCampaignProgress } from './campaigns.hooks.js';
import { campaignsKeys } from './campaigns.keys.js';
import { createApiError } from './errors.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-16: campaigns, follow-up and control.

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

function campaign(overrides: Partial<CampaignDTO> = {}): CampaignDTO {
  return {
    id: 'k1',
    nombre: 'Matrículas enero',
    estado: 'en_curso',
    filtros: {},
    templateId: 't1',
    parametros: [],
    parametrosDinamicos: [],
    imagen: null,
    totales: { destinatarios: 100, enviados: 10, entregados: 8, fallidos: 0, omitidos: 0 },
    presupuesto: null,
    programadaPara: null,
    iniciadaAt: '2026-12-14T10:00:00.000Z',
    finalizadaAt: null,
    retenidaHasta: null,
    motivo: null,
    createdAt: '2026-12-14T09:00:00.000Z',
    ...overrides,
  };
}

describe('campaigns API (MOB-16)', () => {
  it('hits the existing routes; the tenant never travels', async () => {
    const { transport, requests } = recordingTransport();
    const api = createCampaignsApi(transport, { timeZone: () => 'America/Bogota' });
    await api.list({ page: 2, estado: 'pausada' });
    await api.list({ page: 1 });
    await api.get('k1');
    await api.metrics('k1');
    await api.pause('k1');
    await api.resume('k1');
    await api.cancel('k1');
    await api.reschedule('k1', { programadaPara: '2026-12-20T14:00:00.000Z' });
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /campaigns?page=2&limit=20&estado=pausada',
      'GET /campaigns?page=1&limit=20',
      'GET /campaigns/k1',
      'GET /campaigns/k1/metrics?zona=America%2FBogota',
      'POST /campaigns/k1/pause',
      'POST /campaigns/k1/resume',
      'POST /campaigns/k1/cancel',
      'PATCH /campaigns/k1/schedule',
    ]);
    for (const r of requests) expect(JSON.stringify(r.body ?? {})).not.toContain('tenant');
  });

  it('reschedules as multipart with only what changes', async () => {
    const { transport, requests } = recordingTransport();
    await createCampaignsApi(transport).reschedule('k1', { programadaPara: '2026-12-20T14:00:00.000Z' });
    const form = requests[0]?.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect([...form.entries()]).toEqual([['programadaPara', '2026-12-20T14:00:00.000Z']]);
    expect(requests[0]?.timeoutMs).toBe(60_000);
  });

  it('reads the next opening of a time outside the sending hours', () => {
    const opening = '2026-12-15T13:00:00.000Z';
    expect(scheduleOpeningFromError(createApiError(422, { message: 'Fuera', siguienteApertura: opening }))).toBe(opening);
    expect(scheduleOpeningFromError(createApiError(422, { message: 'Fuera', siguienteApertura: null }))).toBeNull();
    expect(scheduleOpeningFromError(createApiError(409, { message: 'Ya no está programada' }))).toBeUndefined();
    expect(scheduleOpeningFromError(new Error('offline'))).toBeUndefined();
  });
});

describe('campaignsKeys', () => {
  it('keeps the keys the web already used', () => {
    expect(campaignsKeys.root).toEqual(['campaigns']);
    expect(campaignsKeys.list({ page: 1 })).toEqual(['campaigns', { page: 1 }]);
    expect(campaignsKeys.detail('k1')).toEqual(['campaign', 'k1']);
    expect(campaignsKeys.metrics('k1')).toEqual(['campaigns', 'k1', 'metrics']);
  });
});

describe('applyCampaignProgress', () => {
  it('writes state and totals into the detail and the endless lists', () => {
    const qc = new QueryClient();
    const detail: CampaignDetailDTO = {
      ...campaign(),
      plantilla: null,
      desglose: { pendiente: 90, enviado: 2, entregado: 8, fallido: 0, omitido: 0 },
    };
    qc.setQueryData(campaignsKeys.detail('k1'), detail);
    const pages: InfiniteData<CampaignPage> = {
      pages: [{ data: [campaign(), campaign({ id: 'k2' })], page: 1, limit: 20, total: 2 }],
      pageParams: [1],
    };
    qc.setQueryData(campaignsKeys.pages(undefined), pages);

    const totales = { destinatarios: 100, enviados: 60, entregados: 50, fallidos: 1, omitidos: 0 };
    applyCampaignProgress(qc, { campaignId: 'k1', estado: 'en_curso', totales, retenidaHasta: '2026-12-15T13:00:00.000Z' });

    const next = qc.getQueryData<CampaignDetailDTO>(campaignsKeys.detail('k1'));
    expect(next?.totales).toEqual(totales);
    expect(next?.retenidaHasta).toBe('2026-12-15T13:00:00.000Z');
    expect(next?.desglose.pendiente).toBe(90);
    const list = qc.getQueryData<InfiniteData<CampaignPage>>(campaignsKeys.pages(undefined));
    expect(list?.pages[0]?.data[0]?.totales).toEqual(totales);
    expect(list?.pages[0]?.data[1]?.totales.enviados).toBe(10);
  });
});
