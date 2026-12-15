import { describe, expect, it } from 'vitest';
import { foldForSearch, matchesSearch } from './search.js';

describe('search', () => {
  it('folds case and accents', () => {
    expect(foldForSearch('Gómez ÁVILA')).toBe('gomez avila');
  });

  it('matches any of the texts, ignoring case and accents', () => {
    expect(matchesSearch('gomez', 'Ana', 'Laura Gómez')).toBe(true);
    expect(matchesSearch('PROMO', 'promoción octubre')).toBe(true);
    expect(matchesSearch('ruiz', 'Ana', null, undefined)).toBe(false);
  });

  it('an empty or blank query matches everything', () => {
    expect(matchesSearch('', 'Ana')).toBe(true);
    expect(matchesSearch('   ')).toBe(true);
  });
});
