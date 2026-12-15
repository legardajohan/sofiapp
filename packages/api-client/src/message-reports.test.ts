import { describe, expect, it } from 'vitest';
import { createMessageReportsApi, MESSAGE_REPORTS_PAGE_SIZE } from './message-reports.api.js';
import { messageReportsKeys } from './message-reports.keys.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-19: reports of Sofi's answers.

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

describe('createMessageReportsApi', () => {
  it('lists by status and page, and reviews with the only allowed move', async () => {
    const { transport, requests } = recordingTransport();
    const api = createMessageReportsApi(transport);

    await api.list('open', 1);
    await api.list('reviewed', 3, 50);
    await api.review('r 1');

    expect(requests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['GET', `/message-reports?status=open&page=1&limit=${MESSAGE_REPORTS_PAGE_SIZE}`, undefined],
      ['GET', '/message-reports?status=reviewed&page=3&limit=50', undefined],
      ['PATCH', '/message-reports/r%201', { status: 'reviewed' }],
    ]);
    expect(JSON.stringify(requests)).not.toContain('tenantId');
  });
});

describe('messageReportsKeys', () => {
  it('keeps the web key and puts the mobile list under the same root', () => {
    expect(messageReportsKeys.list('open', 2)).toEqual(['message-reports', 'open', 2]);
    expect(messageReportsKeys.pages('reviewed')).toEqual(['message-reports', 'pages', 'reviewed']);
    expect(messageReportsKeys.pages('open')[0]).toBe(messageReportsKeys.root[0]);
  });
});
