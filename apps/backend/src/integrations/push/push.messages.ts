import type { PushEventType } from './push-provider.interface.js';

/** Title shown on every push. */
export const PUSH_TITLE = 'SofiApp';

/**
 * Fixed, generic texts (Spanish: shown to the end user). On a locked screen they never reveal who
 * wrote or what (ADR 0025 D8).
 */
export const PUSH_MESSAGES: Readonly<Record<PushEventType, string>> = {
  'message.new': 'Tienes un mensaje nuevo',
  'conversation.assigned': 'Te asignaron una conversación',
  'conversation.handoff': 'Sofi te transfirió una conversación',
};
