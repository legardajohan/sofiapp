import type { IAppConfig } from '@sofiapp/shared/account';
import type { HttpTransport } from './transport.js';

export interface AppConfigApi {
  get(): Promise<IAppConfig>;
}

/** Public app config, read before the login (MOB-05 D5): no session, never a refresh. */
export function createAppConfigApi(transport: HttpTransport): AppConfigApi {
  return {
    get: () => transport.request<IAppConfig>({ method: 'GET', path: '/app/config', authenticated: false }),
  };
}
