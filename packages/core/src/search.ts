/** Lower case without accents: «Gómez» and «gomez» compare equal. */
export function foldForSearch(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Whether any of the texts contains the query, ignoring case and accents. An empty query matches
 * everything, so a list with a cleared search shows whole again.
 */
export function matchesSearch(query: string, ...texts: readonly (string | null | undefined)[]): boolean {
  const needle = foldForSearch(query.trim());
  if (needle === '') return true;
  return texts.some((t) => t != null && foldForSearch(t).includes(needle));
}
