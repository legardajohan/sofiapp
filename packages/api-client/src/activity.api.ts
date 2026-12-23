import type { HttpTransport } from './transport.js';

export interface ActivityApi {
  /** Active-time heartbeat (HU-REP-06). No body: who and when are decided by the API. */
  heartbeat(): Promise<void>;
}

export function createActivityApi(transport: HttpTransport): ActivityApi {
  return {
    heartbeat: async () => {
      await transport.request<unknown>({ method: 'POST', path: '/activity/heartbeat' });
    },
  };
}
