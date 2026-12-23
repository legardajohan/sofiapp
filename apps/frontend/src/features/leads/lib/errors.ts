import axios from 'axios';
import { isApiError } from '@sofiapp/api-client';

/**
 * Extrae el `leadId` que el backend adjunta al 409 por teléfono duplicado (`AppError.details`).
 * Es lo que permite ofrecer "Ver lead existente" en vez de dejar al asesor en un callejón sin
 * salida. Devuelve `null` para cualquier otro error.
 */
export function leadIdEnConflicto(error: unknown): string | null {
  // MOB-14: lead requests go through `@sofiapp/api-client`; its `ApiError` carries the same body.
  let body: unknown;
  if (isApiError(error) && error.status === 409) body = error.data;
  else if (axios.isAxiosError(error) && error.response?.status === 409) body = error.response.data;
  else return null;
  const leadId = (body as { leadId?: unknown } | undefined)?.leadId;
  return typeof leadId === 'string' ? leadId : null;
}

/** Mensaje del backend si lo hay: dice más que un genérico. */
export function motivo(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error) && typeof error.response?.data?.message === 'string') {
    return error.response.data.message;
  }
  if (isApiError(error)) {
    const message = (error.data as { message?: unknown } | undefined)?.message;
    if (typeof message === 'string' && message.trim() !== '') return message;
  }
  return fallback;
}
