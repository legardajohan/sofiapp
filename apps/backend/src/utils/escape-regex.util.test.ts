import { describe, expect, it } from 'vitest';
import { escapeRegex } from './escape-regex.util.js';

describe('escapeRegex', () => {
  it('leaves plain text untouched', () => {
    expect(escapeRegex('Ana María 300')).toBe('Ana María 300');
  });

  it('escapes every metacharacter so it matches literally', () => {
    const raw = '.*+?^${}()|[]\\';
    const pattern = new RegExp(escapeRegex(raw));
    expect(pattern.test(`x${raw}y`)).toBe(true);
    expect(pattern.test('anything')).toBe(false);
  });

  it('neutralises a catastrophic pattern', () => {
    expect(new RegExp(escapeRegex('(a+)+$')).test('aaaa')).toBe(false);
  });
});
