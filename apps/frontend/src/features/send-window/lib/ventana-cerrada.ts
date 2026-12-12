import axios from 'axios';
import { reopeningFromError } from '@sofiapp/api-client';
import { formatReopening } from '@sofiapp/core';
import { SEND_WINDOW_CLOSED_STATUS } from '@sofiapp/shared/send-window';

/** Status con el que el backend bloquea un envío fuera de franja (HU-CONF-01). */
export const STATUS_VENTANA_CERRADA = SEND_WINDOW_CLOSED_STATUS;

/**
 * Si el error es el 423 de la ventana de envío, devuelve la siguiente apertura (`null` si no hay
 * una en el horizonte). Si es cualquier otro error, `undefined`.
 */
export function aperturaDeVentanaCerrada(error: unknown): string | null | undefined {
  // MOB-07: sends go through `@sofiapp/api-client` (its `ApiError`, read by the shared helper since
  // MOB-11); other callers still use axios.
  if (!axios.isAxiosError(error)) return reopeningFromError(error);
  if (error.response?.status !== STATUS_VENTANA_CERRADA) return undefined;
  const valor: unknown = (error.response.data as { siguienteApertura?: unknown } | null)?.siguienteApertura;
  return typeof valor === 'string' ? valor : null;
}

/** «Podrás enviar mañana a las 8:00.» — la misma frase en el banner, el toast y el diálogo. */
export function textoReapertura(apertura: string | null, zonaHoraria?: string): string {
  // MOB-11: the same sentence the mobile app shows (`@sofiapp/core`).
  return formatReopening(apertura, zonaHoraria ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
}
