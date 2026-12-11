// MOB-08 D4: what a push may open. A pure whitelist: the payload comes from outside the app (the
// push service), so nothing in it is trusted beyond a known type and a well-formed id.

/** Push event types the API sends (`push-provider.interface.ts` of the backend). */
export const PUSH_EVENT_TYPES = ['message.new', 'conversation.assigned', 'conversation.handoff'] as const;
export type PushEventType = (typeof PUSH_EVENT_TYPES)[number];

/** Where a tapped push leads: one conversation, or the inbox for anything else. */
export type PushTarget = { kind: 'conversation'; conversationId: string } | { kind: 'inbox' };

/** Same fixed texts the API sends (`push.messages.ts`): the in-app banner never shows server text. */
export const PUSH_TEXTS: Readonly<Record<PushEventType, string>> = {
  'message.new': 'Tienes un mensaje nuevo',
  'conversation.assigned': 'Te asignaron una conversación',
  'conversation.handoff': 'Sofi te transfirió una conversación',
};

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export function isPushEventType(value: unknown): value is PushEventType {
  return typeof value === 'string' && (PUSH_EVENT_TYPES as readonly string[]).includes(value);
}

/** The data of a push → the only place it may open. Never a free route. */
export function targetForPush(data: unknown): PushTarget {
  if (typeof data !== 'object' || data === null) return { kind: 'inbox' };
  const { type, conversationId } = data as Record<string, unknown>;
  if (!isPushEventType(type) || typeof conversationId !== 'string' || !OBJECT_ID.test(conversationId)) {
    return { kind: 'inbox' };
  }
  return { kind: 'conversation', conversationId };
}

/** The expo-router href of a target. */
export function hrefForTarget(target: PushTarget): '/' | `/conversations/${string}` {
  return target.kind === 'conversation' ? `/conversations/${target.conversationId}` : '/';
}
