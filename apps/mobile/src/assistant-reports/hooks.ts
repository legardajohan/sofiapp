import { createMessageReportsHooks, type MessageReportsHooks } from '@sofiapp/api-client';
import { hasCompanyRole, SETTINGS_ROLES } from '@sofiapp/core';
import { messageReportsApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';

// MOB-19: the same report hooks as the web, over the Bearer transport.
export const messageReportsHooks: MessageReportsHooks = createMessageReportsHooks(messageReportsApi);

/**
 * May this user see the reports? The gate of the «Más» entry (`SETTINGS_ROLES`, twin of the web's
 * `RequireConfiguracion`). Hide-only: the API decides, and a 403 says the same.
 */
export function useCanSeeAssistantReports(): boolean {
  const user = useSessionStore((s) => s.user);
  return hasCompanyRole(user, SETTINGS_ROLES);
}
