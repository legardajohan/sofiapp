import { PUSH_TEXTS } from '@sofiapp/shared/notifications';
import type { PushEventType } from './push-provider.interface.js';

/** Title shown on every push. */
export const PUSH_TITLE = 'SofiApp';

/**
 * Android notification channels (MOB-08 D2). The app creates them with the same ids; `reminders`
 * carries the pending-task reminders (MOB-13).
 */
export const PUSH_CHANNELS = ['messages', 'assignments', 'reminders'] as const;
export type PushChannel = (typeof PUSH_CHANNELS)[number];

/** Channel of each event: the user can silence new messages and keep assignments, or the reverse. */
export const PUSH_CHANNEL_OF: Readonly<Record<PushEventType, PushChannel>> = {
  'message.new': 'messages',
  'conversation.assigned': 'assignments',
  'conversation.handoff': 'assignments',
  'pendiente.due': 'reminders',
};

/**
 * Fixed, generic texts (Spanish: shown to the end user). On a locked screen they never reveal who
 * wrote or what (ADR 0027 D8). The same list the app shows in its in-app banner.
 */
export const PUSH_MESSAGES: Readonly<Record<PushEventType, string>> = PUSH_TEXTS;
