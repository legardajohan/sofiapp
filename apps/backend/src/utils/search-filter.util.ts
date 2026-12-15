import type { FilterQuery } from 'mongoose';
import { escapeRegex } from './escape-regex.util.js';

/** Fewer digits than this would match almost every phone: they only search the name. */
export const MIN_PHONE_DIGITS = 3;

/**
 * `$or` clauses of the free-text search (MOB-14 D3) over documents with `nombre` and `telefono`
 * (leads and contacts). The name matches case-insensitively; the phone matches the digits of the
 * text, so `+57 300-111` finds `57300111…`. The text is always escaped: it is matched literally.
 *
 * Returns `null` without text. The clauses go inside a filter that `findScoped`/`countScoped`
 * prefix with the `tenantId`; they never run on their own.
 */
export function searchClauses<T>(text: string | undefined): FilterQuery<T>[] | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;

  const clauses: FilterQuery<T>[] = [
    { nombre: { $regex: escapeRegex(trimmed), $options: 'i' } } as FilterQuery<T>,
  ];
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= MIN_PHONE_DIGITS) {
    clauses.push({ telefono: { $regex: escapeRegex(digits) } } as FilterQuery<T>);
  }
  return clauses;
}
