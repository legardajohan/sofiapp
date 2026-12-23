import axios from 'axios';
import { deleteBlockFromError } from '@sofiapp/api-client';
import type { BloqueoBorrado, MotivoBloqueo } from '../types.js';

const MOTIVOS: MotivoBloqueo[] = ['en_uso', 'entrada'];

/**
 * Reads the `409` the API answers when a stage cannot be deleted.
 *
 * The dialog needs more than the text: with `en_uso` it asks where the leads go (MOB-15 D1) or
 * offers to archive, with `entrada` it only explains. Since MOB-15 the call goes through
 * `@sofiapp/api-client` (`ApiError`); an axios error is still read for safety.
 */
export function bloqueoEnError(error: unknown): BloqueoBorrado | null {
  const shared = deleteBlockFromError(error);
  if (shared) return { motivo: shared.reason, enUso: shared.inUse };

  if (!axios.isAxiosError(error) || error.response?.status !== 409) return null;
  const data = error.response.data as { motivo?: unknown; enUso?: unknown } | undefined;
  const motivo = MOTIVOS.find((m) => m === data?.motivo);
  if (!motivo) return null;
  return { motivo, enUso: typeof data?.enUso === 'number' ? data.enUso : 0 };
}
