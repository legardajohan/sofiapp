import { ENTRY_STAGE_KEY, type ManagedStageDTO } from '@sofiapp/shared/catalog';

// MOB-15: pure rules of the stages and tags management screens, shared by web and mobile.

type StageLike = Pick<ManagedStageDTO, 'id' | 'key' | 'orden' | 'activo'>;

/**
 * The list as the server will leave it after `PATCH /api/estados/orden` with `ids`, renumbering
 * `orden` 0..n-1. Stages missing from `ids` keep their relative order at the end: losing a row over
 * a stray id would be far worse than seeing it moved (was the web's `ordenarComo`).
 */
export function orderLike<T extends StageLike>(stages: readonly T[], ids: readonly string[]): T[] {
  const byId = new Map(stages.map((s) => [s.id, s]));
  const ordered = ids.flatMap((id) => {
    const stage = byId.get(id);
    return stage ? [stage] : [];
  });
  const rest = stages.filter((s) => !ids.includes(s.id));
  return [...ordered, ...rest].map((stage, orden) => ({ ...stage, orden }));
}

/** Stages by their `orden`, the way the funnel shows them. */
export function sortByOrder<T extends StageLike>(stages: readonly T[]): T[] {
  return [...stages].sort((a, b) => a.orden - b.orden);
}

/**
 * The whole order after swapping `id` with its neighbour, or `null` when it cannot move that way.
 * Only active stages move among themselves (archived ones sit at the end and are not in the funnel);
 * the returned list still holds **every** stage, as the API requires.
 */
function moveBy<T extends StageLike>(stages: readonly T[], id: string, step: -1 | 1): string[] | null {
  const sorted = sortByOrder(stages);
  const active = sorted.filter((s) => s.activo);
  const archived = sorted.filter((s) => !s.activo);
  const index = active.findIndex((s) => s.id === id);
  const target = index + step;
  if (index < 0 || target < 0 || target >= active.length) return null;
  const moved = [...active];
  const current = moved[index]!;
  moved[index] = moved[target]!;
  moved[target] = current;
  return [...moved, ...archived].map((s) => s.id);
}

/** Every stage id after moving `id` one place up, or `null` if it is already first. */
export function moveUp<T extends StageLike>(stages: readonly T[], id: string): string[] | null {
  return moveBy(stages, id, -1);
}

/** Every stage id after moving `id` one place down, or `null` if it is already last. */
export function moveDown<T extends StageLike>(stages: readonly T[], id: string): string[] | null {
  return moveBy(stages, id, 1);
}

/** The management order: active stages by `orden`, then archived ones by `orden`. */
export function stagesForManagement<T extends StageLike>(stages: readonly T[]): T[] {
  const sorted = sortByOrder(stages);
  return [...sorted.filter((s) => s.activo), ...sorted.filter((s) => !s.activo)];
}

/** The entry stage (where converted leads are born) can be neither deleted nor archived. */
export function canDeleteStage(stage: Pick<ManagedStageDTO, 'key'>): boolean {
  return stage.key !== ENTRY_STAGE_KEY;
}

/** Where the leads of `stage` may go when it is deleted: the other active stages, in order. */
export function reassignTargets<T extends StageLike>(stages: readonly T[], stage: Pick<T, 'id'>): T[] {
  return sortByOrder(stages).filter((s) => s.activo && s.id !== stage.id);
}

/** Why the entry stage cannot be deleted (UI text, Spanish). */
export const ENTRY_STAGE_REASON =
  'Es la etapa donde entran los leads nuevos: se puede editar, pero no eliminar ni archivar.';

// ── Colors ───────────────────────────────────────────────────────────────────────────────────────

/**
 * The colors offered for stages and tags, the same on web and mobile. Traffic-light tones first:
 * they are the vocabulary the rest of the CRM already uses.
 */
export const CATALOG_COLOR_PRESETS: readonly { hex: string; name: string }[] = [
  { hex: '#16A34A', name: 'Verde (avanza)' },
  { hex: '#EA580C', name: 'Naranja (requiere atención)' },
  { hex: '#DC2626', name: 'Rojo (en riesgo)' },
  { hex: '#2563EB', name: 'Azul (informativo)' },
  { hex: '#7C3AED', name: 'Violeta' },
  { hex: '#0891B2', name: 'Cian' },
  { hex: '#CA8A04', name: 'Ámbar' },
  { hex: '#475569', name: 'Gris' },
];

export type ColorTheme = 'light' | 'dark';

export interface TagColors {
  /** Chip background: the tag color already composed over the surface (opaque). */
  bg: string;
  /** Text color, with guaranteed contrast against `bg`. */
  fg: string;
  border: string;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** The surface the chip is painted on: `--card` of each theme. */
const SURFACE: Record<ColorTheme, Rgb> = {
  light: { r: 255, g: 255, b: 255 },
  dark: { r: 28, g: 30, b: 39 },
};

/** How much color the chip background lets through. Dark needs a bit more not to disappear. */
const BG_ALPHA: Record<ColorTheme, number> = { light: 0.16, dark: 0.24 };
const BORDER_ALPHA: Record<ColorTheme, number> = { light: 0.32, dark: 0.4 };

const MIN_CONTRAST = 4.5;

const FALLBACK: Record<ColorTheme, TagColors> = {
  light: { bg: 'hsl(248 40% 96.1%)', fg: 'hsl(231 7.6% 30%)', border: 'hsl(235 25% 88%)' },
  dark: { bg: 'hsl(228 16% 18%)', fg: 'hsl(250 20% 88%)', border: 'hsl(228 14% 26%)' },
};

function parseHex(hex: string): Rgb | null {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return null;
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

function toCss({ r, g, b }: Rgb): string {
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
}

/** Alpha composition over an opaque background: the resulting color, already without transparency. */
function compose(color: Rgb, background: Rgb, alpha: number): Rgb {
  return {
    r: color.r * alpha + background.r * (1 - alpha),
    g: color.g * alpha + background.g * (1 - alpha),
    b: color.b * alpha + background.b * (1 - alpha),
  };
}

/** WCAG 2.1 relative luminance. */
function luminance({ r, g, b }: Rgb): number {
  const channel = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two opaque colors, from 1 to 21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Linear mix towards black (`t < 0`) or white (`t > 0`). */
function shift(color: Rgb, t: number): Rgb {
  const target = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  return {
    r: color.r + (target - color.r) * k,
    g: color.g + (target - color.g) * k,
    b: color.b + (target - color.b) * k,
  };
}

/** Pushes the color towards black (light) or white (dark) until it meets the minimum contrast. */
function readableText(color: Rgb, background: Rgb, theme: ColorTheme): Rgb {
  if (contrastRatio(color, background) >= MIN_CONTRAST) return color;
  const direction = theme === 'light' ? -1 : 1;
  for (let step = 1; step <= 20; step += 1) {
    const candidate = shift(color, direction * (step / 20));
    if (contrastRatio(candidate, background) >= MIN_CONTRAST) return candidate;
  }
  return theme === 'light' ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };
}

/**
 * Chip colors for a tenant color (a stage or a tag). The hex is tenant data, not a design token,
 * so nothing guarantees it is legible: the background is composed over the real surface and the
 * text is adjusted until it reaches 4.5:1 (WCAG AA) in each theme.
 */
export function tagColors(hex: string, theme: ColorTheme): TagColors {
  const color = parseHex(hex);
  if (!color) return FALLBACK[theme];
  const surface = SURFACE[theme];
  const bg = compose(color, surface, BG_ALPHA[theme]);
  const border = compose(color, surface, BORDER_ALPHA[theme]);
  return { bg: toCss(bg), fg: toCss(readableText(color, bg, theme)), border: toCss(border) };
}

/** The real contrast of the pair `tagColors` paints, for tests. */
export function tagContrast(hex: string, theme: ColorTheme): number {
  const color = parseHex(hex);
  if (!color) return 21;
  const bg = compose(color, SURFACE[theme], BG_ALPHA[theme]);
  return contrastRatio(readableText(color, bg, theme), bg);
}
