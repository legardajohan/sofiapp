/** Error of any API call made through a transport (MOB-03). `status: 0` = no HTTP answer. */
export interface ApiError extends Error {
  name: 'ApiError';
  status: number;
  /** Machine-readable code from the body (`SUBSCRIPTION_REQUIRED`, `USER_HAS_DEPENDENCIES`…). */
  code?: string;
  /** Parsed response body, if any. */
  data: unknown;
}

/** Shown when the server gave no message of its own (Spanish: end-user text). */
const GENERIC_MESSAGE = 'No se pudo completar la solicitud.';
export const NETWORK_MESSAGE = 'No se pudo conectar con el servidor.';
export const TIMEOUT_MESSAGE = 'La solicitud tardó demasiado. Intenta de nuevo.';

function bodyField(data: unknown, field: string): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const value = (data as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : undefined;
}

/** The `message` the API put in the body, if it did. */
export function serverMessage(data: unknown): string | undefined {
  return bodyField(data, 'message');
}

export function createApiError(status: number, data: unknown, fallbackMessage = GENERIC_MESSAGE): ApiError {
  const error = new Error(serverMessage(data) ?? fallbackMessage) as ApiError;
  error.name = 'ApiError';
  error.status = status;
  const code = bodyField(data, 'code');
  if (code !== undefined) error.code = code;
  error.data = data;
  return error;
}

export function isApiError(error: unknown): error is ApiError {
  return (
    error instanceof Error &&
    error.name === 'ApiError' &&
    typeof (error as Partial<ApiError>).status === 'number'
  );
}

/**
 * The message the API sent for this error, or `fallback`. Same rule the web used with axios
 * (`error.response.data.message`): a network error or a body without `message` uses `fallback`.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  return isApiError(error) ? (serverMessage(error.data) ?? fallback) : fallback;
}
