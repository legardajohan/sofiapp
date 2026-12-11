import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

// MOB-08 D8: nothing personal leaves the phone in a crash report. Pure functions, so the filter is
// tested without Sentry. What is removed:
// - request bodies, cookies, headers and query strings;
// - emails, phone numbers, `Bearer …` values, JWTs and Expo push tokens inside any text;
// - console breadcrumbs (they may print anything) and the user, except its opaque id.

const PATTERNS: readonly [RegExp, string][] = [
  [/Expo(?:nent)?PushToken\[[^\]]*\]/g, '[push-token]'],
  [/Bearer\s+[\w.~+/=-]+/gi, 'Bearer [redacted]'],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[jwt]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]'],
  // Seven or more digits, with the usual separators: phone numbers and documents.
  [/\+?\d(?:[\s().-]?\d){6,}/g, '[number]'],
];

export function scrubText(text: string): string {
  return PATTERNS.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
}

/** `https://api/x?token=1#y` → `https://api/x`. */
export function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (breadcrumb.category === 'console') return null;
  const clean: Breadcrumb = { ...breadcrumb };
  if (clean.message) clean.message = scrubText(clean.message);
  if (clean.data) {
    const data: Record<string, unknown> = {};
    // Only the shape of a request survives: method, status and the path without its query.
    for (const key of ['method', 'status_code', 'url'] as const) {
      const value = clean.data[key];
      if (value === undefined) continue;
      data[key] = key === 'url' && typeof value === 'string' ? scrubText(stripQuery(value)) : value;
    }
    clean.data = data;
  }
  return clean;
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const clean: ErrorEvent = { ...event };
  if (clean.message) clean.message = scrubText(clean.message);
  if (clean.request) {
    clean.request = {
      method: clean.request.method,
      url: clean.request.url ? scrubText(stripQuery(clean.request.url)) : undefined,
    };
  }
  clean.user = clean.user?.id === undefined ? undefined : { id: clean.user.id };
  delete clean.extra;
  if (clean.exception?.values) {
    clean.exception = {
      ...clean.exception,
      values: clean.exception.values.map((value) => ({
        ...value,
        value: value.value === undefined ? undefined : scrubText(value.value),
      })),
    };
  }
  if (clean.breadcrumbs) {
    clean.breadcrumbs = clean.breadcrumbs.map(scrubBreadcrumb).filter((b): b is Breadcrumb => b !== null);
  }
  return clean;
}
