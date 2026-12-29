import type { IChannelStatusResponse } from '../api.js';

const DAY_MS = 86_400_000;
/** First warning threshold, the same one the backend notifies at. */
const SOON_DAYS = 15;

export interface TokenExpiry {
  label: string;
  detail: string;
  soon: boolean;
}

/** `null` when the API does not send these fields yet. An unknown date is said to be unknown. */
export function describeTokenExpiry(status: IChannelStatusResponse, now: Date): TokenExpiry | null {
  if (status.tokenExpiresAt === undefined) return null;
  if (status.tokenExpiresAt === null) {
    return {
      label: 'Fecha desconocida',
      detail: status.tokenCheckedAt
        ? 'Meta no informó cuándo vence. Te avisaremos si deja de funcionar.'
        : 'Todavía no se ha podido consultar con Meta.',
      soon: false,
    };
  }
  const expires = new Date(status.tokenExpiresAt);
  return {
    label: expires.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }),
    detail: 'Antes de esa fecha hay que volver a conectar la cuenta.',
    soon: expires.getTime() - now.getTime() <= SOON_DAYS * DAY_MS,
  };
}
