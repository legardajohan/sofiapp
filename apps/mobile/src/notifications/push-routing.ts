// MOB-08 D4: what a push may open. A pure whitelist: the payload comes from outside the app (the
// push service), so nothing in it is trusted beyond a known type and a well-formed id.
import { PUSH_EVENT_TYPES, type PushEventType } from '@sofiapp/shared/notifications';

// MOB-13: the event list and its fixed texts are shared with the API (`@sofiapp/shared/notifications`),
// so the app never meets a type it does not know.
export { PUSH_EVENT_TYPES, PUSH_TEXTS } from '@sofiapp/shared/notifications';
export type { PushEventType } from '@sofiapp/shared/notifications';

/** Where a tapped push leads: one conversation, one pending task (MOB-13), or the inbox otherwise. */
export type PushTarget =
  | { kind: 'conversation'; conversationId: string }
  | { kind: 'pending'; pendienteId: string }
  | { kind: 'inbox' };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID.test(value);
}

export function isPushEventType(value: unknown): value is PushEventType {
  return typeof value === 'string' && (PUSH_EVENT_TYPES as readonly string[]).includes(value);
}

/** The data of a push → the only place it may open. Never a free route. */
export function targetForPush(data: unknown): PushTarget {
  if (typeof data !== 'object' || data === null) return { kind: 'inbox' };
  const { type, conversationId, pendienteId } = data as Record<string, unknown>;
  if (!isPushEventType(type)) return { kind: 'inbox' };
  if (type === 'pendiente.due') {
    return isObjectId(pendienteId) ? { kind: 'pending', pendienteId } : { kind: 'inbox' };
  }
  return isObjectId(conversationId) ? { kind: 'conversation', conversationId } : { kind: 'inbox' };
}

/** The expo-router href of a target. */
export function hrefForTarget(target: PushTarget): '/' | `/conversations/${string}` | `/organizer/${string}` {
  if (target.kind === 'conversation') return `/conversations/${target.conversationId}`;
  if (target.kind === 'pending') return `/organizer/${target.pendienteId}`;
  return '/';
}
