import { createReportsHooks, isApiError, type ReportsHooks } from '@sofiapp/api-client';
import { canSeeReports } from '@sofiapp/core';
import { reportsApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';

// MOB-17: the same report hooks as the web, over the Bearer transport.
export const reportsHooks: ReportsHooks = createReportsHooks(reportsApi);

/** May this user see Reports? The gate of the «Más» entry (`REPORTS_ROLES`). Hide-only: the API decides. */
export function useCanSeeReports(): boolean {
  const user = useSessionStore((s) => s.user);
  return canSeeReports(user);
}

export function isForbidden(error: unknown): boolean {
  return isApiError(error) && error.status === 403;
}

export const NO_ACCESS = {
  title: 'Los reportes no están disponibles para tu rol',
  description: 'Pídele al administrador de tu empresa que te dé acceso.',
} as const;
