/**
 * App version checks (MOB-05 D5). Only `major.minor.patch`, as the stores show it.
 */
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

function parse(version: string): [number, number, number] | null {
  const match = VERSION.exec(version.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Negative, zero or positive, like `Array.sort`. Malformed versions compare as equal. */
export function compareVersions(a: string, b: string): number {
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return 0;
  for (let i = 0; i < 3; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * True when the installed version is older than the minimum. False on malformed input or a missing
 * value: a bad configuration must never lock users out.
 */
export function isBelowMinimum(installed: string | null | undefined, minimum: string | null | undefined): boolean {
  if (!installed || !minimum) return false;
  if (!parse(installed) || !parse(minimum)) return false;
  return compareVersions(installed, minimum) < 0;
}
