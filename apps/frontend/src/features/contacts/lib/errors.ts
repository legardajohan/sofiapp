import axios from 'axios';
import { isApiError } from '@sofiapp/api-client';

/** Mensaje del backend si lo hay: dice más que un genérico ("Correo inválido" > "Error"). */
export function errorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown } | undefined;
    if (typeof data?.message === 'string') return data.message;
  }
  // MOB-12: the card and the notes go through `@sofiapp/api-client`; same rule for its `ApiError`.
  if (isApiError(error)) {
    const data = error.data as { message?: unknown } | undefined;
    if (typeof data?.message === 'string') return data.message;
  }
  return fallback;
}

/**
 * Un 403 en las notas **no es un fallo a mostrar**: es que el usuario no tiene el rol para
 * verlas. La tarjeta se oculta en silencio en vez de acusar un error que no lo es.
 */
export function esSinPermiso(error: unknown): boolean {
  return (axios.isAxiosError(error) && error.response?.status === 403) || (isApiError(error) && error.status === 403);
}
