import { createCatalogHooks, type CatalogHooks } from '@sofiapp/api-client';
import { canConfigure } from '@sofiapp/core';
import { catalogApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';

// MOB-15: the same stages and tags hooks as the web, over the Bearer transport.
export const catalogHooks: CatalogHooks = createCatalogHooks(catalogApi);

/**
 * May this user manage stages and tags? `SETTINGS_ROLES` of `@sofiapp/core`, the same constant the
 * «Más» entries use. Hide-only: the API decides, and a 403 says the same.
 */
export function useCanConfigure(): boolean {
  const user = useSessionStore((s) => s.user);
  return canConfigure(user);
}

/** What the management screens show to a role that may not use them. */
export const CATALOG_NO_ACCESS = {
  title: 'Esta configuración no está disponible para tu rol',
  description: 'Pídele al administrador de tu empresa que te dé acceso.',
} as const;
