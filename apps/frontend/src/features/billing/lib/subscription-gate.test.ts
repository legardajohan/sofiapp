import { describe, expect, it } from 'vitest';
import { resolveSubscriptionGate } from './subscription-gate.js';

const base = { rol: 'admin', esPrincipal: false, session: undefined, sessionFailed: false } as const;

describe('resolveSubscriptionGate', () => {
  it('is open for the superadmin whatever the session says', () => {
    expect(resolveSubscriptionGate({ ...base, rol: 'superadmin', session: { subscriptionRequired: true } })).toBe('open');
  });

  it('is loading without session data and without error', () => {
    expect(resolveSubscriptionGate(base)).toBe('loading');
  });

  it('is open without session data when the request failed', () => {
    expect(resolveSubscriptionGate({ ...base, sessionFailed: true })).toBe('open');
  });

  it('is open when the subscription is not required', () => {
    expect(resolveSubscriptionGate({ ...base, session: { subscriptionRequired: false } })).toBe('open');
  });

  it('is locked-principal for the principal when required', () => {
    expect(
      resolveSubscriptionGate({ ...base, esPrincipal: true, session: { subscriptionRequired: true } }),
    ).toBe('locked-principal');
  });

  it('is locked-member for a non principal when required', () => {
    expect(resolveSubscriptionGate({ ...base, session: { subscriptionRequired: true } })).toBe('locked-member');
  });
});
