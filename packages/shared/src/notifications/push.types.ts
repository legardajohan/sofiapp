// Push events (MOB-02, MOB-08, MOB-13; ADR 0027 D8). One list for the API and the app, so the app
// never meets a type it does not know. Closed list: a billing event does not compile (rules M2).

export const PUSH_EVENT_TYPES = [
  'message.new',
  'conversation.assigned',
  'conversation.handoff',
  'pendiente.due',
] as const;
export type PushEventType = (typeof PUSH_EVENT_TYPES)[number];

/** Events about one conversation: they carry its id. */
export type ConversationPushType = Exclude<PushEventType, 'pendiente.due'>;

/**
 * The only data a push carries besides a fixed text: its type and one id. Never the message text,
 * contact data, the note or the actor's name (ADR 0006, Ley 1581).
 */
export type PushData =
  | { type: ConversationPushType; conversationId: string }
  | { type: 'pendiente.due'; pendienteId: string };

/** Fixed, generic texts (shown to the end user). A locked screen never reveals who or what. */
export const PUSH_TEXTS: Readonly<Record<PushEventType, string>> = {
  'message.new': 'Tienes un mensaje nuevo',
  'conversation.assigned': 'Te asignaron una conversación',
  'conversation.handoff': 'Sofi te transfirió una conversación',
  'pendiente.due': 'Tienes un pendiente por atender',
};
