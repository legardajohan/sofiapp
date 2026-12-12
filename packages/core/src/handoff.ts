import type { HandoffReason } from '@sofiapp/shared/inbox';

/**
 * Why Sofi handed a conversation to a person (HU-IA-03, HU-IA-07), as the inbox words it. When the
 * conversation carries the name of the admin's own condition, that name is shown instead of `custom`.
 */
export const HANDOFF_REASON_LABEL: Readonly<Record<HandoffReason, string>> = {
  explicit_request: 'Pidió hablar con una persona',
  keyword: 'Escribió una palabra clave',
  custom: 'Cumplió una de tus condiciones',
  low_confidence: 'Sofi no supo responder',
  intent_purchase: 'Mostró intención de compra',
};
