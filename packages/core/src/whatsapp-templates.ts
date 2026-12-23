import type { TemplateCategory } from '@sofiapp/shared/inbox';

// MOB-20 D2: how a WhatsApp template is shown to the person choosing it. Pure functions: the
// template's technical name, its body markup and its `{{n}}` stay untouched for sending.

/** Meta's categories in the words of someone choosing what to send. */
export const TEMPLATE_CATEGORY_LABEL: Readonly<Record<TemplateCategory, string>> = {
  MARKETING: 'Promoción',
  UTILITY: 'Servicio',
  AUTHENTICATION: 'Verificación',
};

/** `promocion_octubre` → «Promocion octubre»; a trailing version (`_v1`) is dropped. */
export function templateDisplayName(name: string): string {
  const words = name
    .replace(/_v\d+$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (words === '') return name;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The samples every WhatsApp Business account gets from Meta: real, sendable, rarely meant. */
const META_SAMPLE = /^(hello_world|jaspers_market_.+|sample_.+)$/i;

export function isMetaSampleTemplate(name: string): boolean {
  return META_SAMPLE.test(name);
}

const LANGUAGE_LABEL: Readonly<Record<string, string>> = {
  en: 'Inglés',
  pt: 'Portugués',
  fr: 'Francés',
  it: 'Italiano',
  de: 'Alemán',
};

/** The template's language when it is not Spanish («Inglés»); `null` for any Spanish variant. */
export function templateLanguageLabel(code: string): string | null {
  const base = code.toLowerCase().split(/[_-]/)[0] ?? '';
  if (base === 'es') return null;
  return LANGUAGE_LABEL[base] ?? code.toUpperCase();
}

/** The person's own templates first and Meta's samples apart, each by readable name. */
export function splitTemplates<T extends { name: string }>(templates: readonly T[]): { own: T[]; samples: T[] } {
  const byName = (a: T, b: T): number => templateDisplayName(a.name).localeCompare(templateDisplayName(b.name), 'es');
  return {
    own: templates.filter((t) => !isMetaSampleTemplate(t.name)).sort(byName),
    samples: templates.filter((t) => isMetaSampleTemplate(t.name)).sort(byName),
  };
}

export type TemplateSegment =
  | { kind: 'text'; text: string; bold: boolean; italic: boolean }
  | { kind: 'variable'; index: number; bold: boolean; italic: boolean };

type Marker = '**' | '*' | '_';
const TOKEN = /\*\*|\*|_|\{\{(\d+)\}\}/g;

/** Whether `marker` opens or closes a span here: it needs a partner on the same line. */
function closesLater(body: string, from: number, marker: Marker): boolean {
  const lineEnd = body.indexOf('\n', from);
  const rest = body.slice(from, lineEnd === -1 ? undefined : lineEnd);
  if (marker === '*') return /(^|[^*])\*(?!\*)/.test(rest);
  return rest.includes(marker);
}

/**
 * The body split for display: plain text, bold (`*…*`, and the `**…**` some campaign templates
 * carry) and italic (`_…_`) without their marks, and each `{{n}}` as its own segment so it can be
 * drawn as a placeholder. A mark without its partner on the line stays as text (`snake_case`, `5*`).
 */
export function templateSegments(body: string): TemplateSegment[] {
  const out: TemplateSegment[] = [];
  let bold: Marker | null = null;
  let italic = false;
  let cursor = 0;

  const pushText = (text: string): void => {
    if (text === '') return;
    const last = out[out.length - 1];
    if (last?.kind === 'text' && last.bold === (bold !== null) && last.italic === italic) last.text += text;
    else out.push({ kind: 'text', text, bold: bold !== null, italic });
  };

  for (const match of body.matchAll(TOKEN)) {
    const at = match.index;
    const token = match[0];
    pushText(body.slice(cursor, at));
    cursor = at + token.length;

    if (match[1] !== undefined) {
      out.push({ kind: 'variable', index: Number(match[1]), bold: bold !== null, italic });
      continue;
    }
    const marker = token as Marker;
    if (marker === '_') {
      // An underscore inside a word is part of it, never a mark.
      const before = body[at - 1] ?? ' ';
      const opening = !italic && /[\s(¡¿"'*]/.test(before) && closesLater(body, cursor, '_');
      if (italic || opening) italic = !italic;
      else pushText(token);
      continue;
    }
    if (bold === marker) bold = null;
    else if (bold === null && closesLater(body, cursor, marker)) bold = marker;
    else pushText(token);
  }
  pushText(body.slice(cursor));
  return out;
}
