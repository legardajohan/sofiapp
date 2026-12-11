import type { PushEventType } from './push-provider.interface.js';

/** Title shown on every push. */
export const PUSH_TITLE = 'SofiApp';

/**
 * Android notification channels (MOB-08 D2). The app creates them with the same ids; `reminders` is
 * reserved for the pending-task reminders of MOB-13.
 */
export const PUSH_CHANNELS = ['messages', 'assignments', 'reminders'] as const;
export type PushChannel = (typeof PUSH_CHANNELS)[number];

/** Channel of each event: the user can silence new messages and keep assignments, or the reverse. */
export const PUSH_CHANNEL_OF: Readonly<Record<PushEventType, PushChannel>> = {
  'message.new': 'messages',
  'conversation.assigned': 'assignments',
  'conversation.handoff': 'assignments',
};

/**
 * Fixed, generic texts (Spanish: shown to the end user). On a locked screen they never reveal who
 * wrote or what (ADR 0027 D8).
 */
export const PUSH_MESSAGES: Readonly<Record<PushEventType, string>> = {
  'message.new': 'Tienes un mensaje nuevo',
  'conversation.assigned': 'Te asignaron una conversación',
  'conversation.handoff': 'Sofi te transfirió una conversación',
};
