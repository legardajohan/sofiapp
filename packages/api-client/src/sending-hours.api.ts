import { SEND_WINDOW_CLOSED_STATUS, type SendWindowStatusDTO } from '@sofiapp/shared/send-window';
import { isApiError } from './errors.js';
import type { HttpTransport } from './transport.js';

export interface SendWindowApi {
  /** Whether each category may send right now (HU-CONF-01). Readable by every company role. */
  getStatus(): Promise<SendWindowStatusDTO>;
}

export function createSendWindowApi(transport: HttpTransport): SendWindowApi {
  return {
    getStatus: () => transport.request<SendWindowStatusDTO>({ method: 'GET', path: '/send-window/status' }),
  };
}

/**
 * If `error` is the 423 a send gets outside the window, the next opening (`null` when there is none
 * in the horizon). Any other error: `undefined`.
 */
export function reopeningFromError(error: unknown): string | null | undefined {
  if (!isApiError(error) || error.status !== SEND_WINDOW_CLOSED_STATUS) return undefined;
  const value: unknown =
    typeof error.data === 'object' && error.data !== null
      ? (error.data as { siguienteApertura?: unknown }).siguienteApertura
      : undefined;
  return typeof value === 'string' ? value : null;
}
