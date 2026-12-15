/**
 * Escapes every regular-expression metacharacter so user text is matched literally (MOB-14 D3).
 * A search box must never become a way to send a regex (or a catastrophic one) to Mongo.
 */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
