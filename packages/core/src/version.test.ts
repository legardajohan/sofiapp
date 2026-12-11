import { describe, expect, it } from 'vitest';
import { compareVersions, isBelowMinimum } from './version.js';

describe('compareVersions', () => {
  it('orders by major, minor and patch numerically', () => {
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0);
    expect(compareVersions('1.2.3', '1.2.4')).toBeLessThan(0);
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0', '10.0.0')).toBeLessThan(0);
  });

  it('treats malformed versions as equal', () => {
    expect(compareVersions('1.2', '1.2.3')).toBe(0);
    expect(compareVersions('abc', '1.0.0')).toBe(0);
  });
});

describe('isBelowMinimum', () => {
  it('is true only when the installed version is older', () => {
    expect(isBelowMinimum('1.0.0', '1.0.1')).toBe(true);
    expect(isBelowMinimum('1.0.1', '1.0.1')).toBe(false);
    expect(isBelowMinimum('1.2.0', '1.0.1')).toBe(false);
  });

  it('never blocks on missing or malformed input', () => {
    expect(isBelowMinimum(null, '1.0.0')).toBe(false);
    expect(isBelowMinimum('1.0.0', undefined)).toBe(false);
    expect(isBelowMinimum('1.0', '2.0.0')).toBe(false);
    expect(isBelowMinimum('1.0.0', 'latest')).toBe(false);
  });
});
