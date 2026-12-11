import type { RegisterDeviceBody } from '@sofiapp/shared/account';
import type { HttpTransport } from './transport.js';

export interface DevicesApi {
  /** Registers or refreshes this install's push token for the caller (MOB-02, MOB-08). */
  register(body: RegisterDeviceBody): Promise<void>;
  /** Drops this install's push token. Logout already does it on the API; this is the explicit way. */
  remove(deviceId: string): Promise<void>;
}

/** Push devices of the caller. User and tenant always come from the token. */
export function createDevicesApi(transport: HttpTransport): DevicesApi {
  return {
    register: async (body) => {
      await transport.request<unknown>({ method: 'POST', path: '/devices', body });
    },
    remove: async (deviceId) => {
      await transport.request<unknown>({ method: 'DELETE', path: `/devices/${encodeURIComponent(deviceId)}` });
    },
  };
}
