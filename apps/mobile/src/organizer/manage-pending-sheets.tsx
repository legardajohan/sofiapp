import type { ReactElement } from 'react';
import { CloseSheet } from './close-sheet';
import { useManagePending } from './manage.store';
import { PostponeSheet } from './postpone-sheet';

/**
 * The close and postpone sheets, mounted once in the `(app)` layout (MOB-13 D6): the list, the detail
 * and the in-app reminder open them through `useManagePending`. Keyed by the pending task, so each
 * opening starts with a clean form.
 */
export function ManagePendingSheets(): ReactElement | null {
  const { action, pending, close } = useManagePending();
  if (!action || !pending) return null;
  return action === 'close' ? (
    <CloseSheet key={`close-${pending.id}`} pending={pending} onClose={close} />
  ) : (
    <PostponeSheet key={`postpone-${pending.id}`} pending={pending} onClose={close} />
  );
}
