import { apiErrorMessage, isApiError } from '@sofiapp/api-client';
import { isSeatMetric, seatLimitMessage } from '@sofiapp/core';
import { USAGE_LIMIT_CODE } from '@sofiapp/shared/auth';

/** What the app says when the company reached a usage limit (MOB-08 D7). Never the server text. */
export const USAGE_LIMIT_MESSAGE = 'Tu empresa alcanzó el límite de uso. Contacta al administrador.';

/**
 * The only way the app turns an API error into text (the mobile lint enforces it).
 * The `429 USAGE_LIMIT` message speaks about the plan, which the app must never show (ADR 0027 D6,
 * store rules M1–M3); every other error keeps the API's own Spanish message.
 */
export function mobileErrorMessage(error: unknown, fallback: string): string {
  if (isApiError(error) && error.code === USAGE_LIMIT_CODE) {
    // MOB-18: a seat limit says how to free a seat, still without speaking about a plan.
    const metric = (error.data as { metric?: unknown } | null)?.metric;
    return isSeatMetric(metric) ? seatLimitMessage(metric) : USAGE_LIMIT_MESSAGE;
  }
  return apiErrorMessage(error, fallback);
}
