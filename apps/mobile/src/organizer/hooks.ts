import { createOrganizerHooks, type OrganizerHooks } from '@sofiapp/api-client';
import { canSeeSensitiveData } from '@sofiapp/core';
import { organizerApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';

// MOB-13: the same Organizer hooks as the web, over the Bearer transport.
export const organizerHooks: OrganizerHooks = createOrganizerHooks(organizerApi);

/**
 * May this user use the Organizer? The same gate as reading notes (RN8 of HU-PDF-01): whoever cannot
 * read a contact's notes does not get their reminders either. Hide-only; the API decides.
 */
export function useCanUseOrganizer(): boolean {
  const user = useSessionStore((s) => s.user);
  return canSeeSensitiveData(user);
}

/**
 * Should reminders show? With permission and the switch on. While the preference loads it counts as
 * on (its default), so a reminder never waits for a second request to appear.
 */
export function useRemindersOn(): boolean {
  const allowed = useCanUseOrganizer();
  const { data } = organizerHooks.usePreference(allowed);
  return allowed && (data?.activo ?? true);
}
