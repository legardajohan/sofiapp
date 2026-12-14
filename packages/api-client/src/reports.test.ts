import { describe, expect, it } from 'vitest';
import { createReportsApi } from './reports.api.js';
import { reportsKeys } from './reports.keys.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-17: tenant reports.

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

describe('createReportsApi', () => {
  it('asks each report with its query, and the zone only where it groups by local time', async () => {
    const { transport, requests } = recordingTransport();
    const api = createReportsApi(transport, { timeZone: () => 'America/Bogota' });
    const range = { desde: '2026-11-15', hasta: '2026-12-14' };

    await api.byAdvisor({ ...range, grupo: 'rol:asesor' });
    await api.advisorActivity({ ...range, granularidad: 'semana' });
    await api.handoffRate(range);
    await api.topProducts({ ...range, top: 5 });
    await api.peakHours(range);
    await api.peakHours({ tz: 'UTC' });

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /reports/by-advisor?desde=2026-11-15&hasta=2026-12-14&grupo=rol%3Aasesor',
      'GET /reports/advisor-activity?desde=2026-11-15&hasta=2026-12-14&granularidad=semana&tz=America%2FBogota',
      'GET /reports/handoff-rate?desde=2026-11-15&hasta=2026-12-14',
      'GET /reports/top-products?desde=2026-11-15&hasta=2026-12-14&top=5',
      'GET /reports/peak-hours?desde=2026-11-15&hasta=2026-12-14&tz=America%2FBogota',
      'GET /reports/peak-hours?tz=UTC',
    ]);
  });

  it('leaves the zone out when there is none', async () => {
    const { transport, requests } = recordingTransport();
    await createReportsApi(transport).peakHours({});
    expect(requests[0]?.path).toBe('/reports/peak-hours');
  });
});

describe('reportsKeys', () => {
  it('keeps the keys the web used, active time under the advisors root', () => {
    expect(reportsKeys.advisors({ grupo: 'rol:asesor' })).toEqual(['reports', 'by-advisor', { grupo: 'rol:asesor' }]);
    expect(reportsKeys.activity({}).slice(0, 3)).toEqual([...reportsKeys.advisorsRoot, 'activity']);
    expect(reportsKeys.peakHours({}).slice(0, 2)).toEqual(reportsKeys.peakHoursRoot);
  });
});
