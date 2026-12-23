import { describe, it, expect } from 'vitest';
import { createAccountApi } from './account.api.js';
import { createAppConfigApi } from './app-config.api.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-05: account and app config endpoints; neither user nor tenant travel from the client (rule 2).

function recordingTransport(): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return undefined as T;
      },
    },
  };
}

describe('createAccountApi', () => {
  it('maps each call to its route and method, authenticated', async () => {
    const { transport, requests } = recordingTransport();
    const api = createAccountApi(transport);

    await api.getAiConsent();
    await api.acceptAiConsent({ textVersion: 'v1', platform: 'android', appVersion: '1.0.0' });
    await api.getDeletionRequest();
    await api.requestDeletion();

    expect(requests.map((r) => `${r.method} ${r.path} ${r.authenticated ?? true}`)).toEqual([
      'GET /account/ai-consent true',
      'POST /account/ai-consent true',
      'GET /account/deletion-request true',
      'POST /account/deletion-request true',
    ]);
    expect(requests[1]?.body).toEqual({ textVersion: 'v1', platform: 'android', appVersion: '1.0.0' });
    expect(requests[3]?.body).toBeUndefined();
  });
});

describe('createAppConfigApi', () => {
  it('reads the public config without a session', async () => {
    const { transport, requests } = recordingTransport();
    await createAppConfigApi(transport).get();
    expect(requests).toEqual([{ method: 'GET', path: '/app/config', authenticated: false }]);
  });
});
