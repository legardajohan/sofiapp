import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { SendCategory, SendWindowStatusDTO } from '@sofiapp/shared/send-window';
import type { SendWindowApi } from './sending-hours.api.js';
import { sendWindowKeys } from './sending-hours.keys.js';

/** A window opens and closes with the clock, with nobody touching anything. */
const STATUS_REFETCH_MS = 60_000;
const STATUS_STALE_MS = 30_000;

export interface SendWindowClosed {
  closed: boolean;
  /** Next opening (ISO) or `null` when there is none in the horizon. */
  opening: string | null;
  /** The policy's zone; `undefined` until the status loads. */
  timeZone: string | undefined;
}

/**
 * Is the window of `category` closed RIGHT NOW? While loading, or if the request fails, it counts as
 * open: the API decides anyway with its 423, and blocking the composer over a slow request would be
 * worse than letting the server say no.
 */
export function sendWindowClosed(status: SendWindowStatusDTO | undefined, category: SendCategory): SendWindowClosed {
  const state = status?.categorias[category];
  return {
    closed: status?.activo === true && state?.permitido === false,
    opening: state?.siguienteApertura ?? null,
    timeZone: status?.zonaHoraria,
  };
}

export interface SendWindowHooks {
  useSendWindowStatus(enabled?: boolean): UseQueryResult<SendWindowStatusDTO>;
  useSendWindowClosed(category: SendCategory): SendWindowClosed;
}

export function createSendWindowHooks(api: SendWindowApi): SendWindowHooks {
  function useSendWindowStatus(enabled = true): UseQueryResult<SendWindowStatusDTO> {
    return useQuery({
      queryKey: sendWindowKeys.status,
      queryFn: () => api.getStatus(),
      enabled,
      refetchInterval: STATUS_REFETCH_MS,
      staleTime: STATUS_STALE_MS,
    });
  }
  return {
    useSendWindowStatus,
    useSendWindowClosed(category) {
      const { data } = useSendWindowStatus();
      return sendWindowClosed(data, category);
    },
  };
}
