interface Sortable {
  tier?: number | null | undefined;
  nombre: string;
}

/** Tier ascending, plans without tier last, ties broken by name. */
export function comparePlansByTier(a: Sortable, b: Sortable): number {
  const ta = a.tier ?? Number.POSITIVE_INFINITY;
  const tb = b.tier ?? Number.POSITIVE_INFINITY;
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.nombre.localeCompare(b.nombre, 'es');
}
