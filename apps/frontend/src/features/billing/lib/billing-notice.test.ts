import { describe, expect, it } from 'vitest';
import { dismissKey, getBillingNotice, isBillingRoute } from './billing-notice.js';
import { NO_PLAN, activeSubscription } from '../billing.test-fixtures.js';

describe('getBillingNotice', () => {
  it('returns null without data', () => {
    expect(getBillingNotice(undefined)).toBeNull();
  });

  it('returns no-plan for sin_plan', () => {
    expect(getBillingNotice(NO_PLAN)?.kind).toBe('no-plan');
  });

  it('returns expired for vencida', () => {
    const n = getBillingNotice(activeSubscription({ estado: 'vencida', daysRemaining: 0, planName: 'Pro' }));
    expect(n?.kind).toBe('expired');
    expect(n?.planName).toBe('Pro');
  });

  it.each([7, 1, 0])('returns expiring with %i days left', (days) => {
    const n = getBillingNotice(activeSubscription({ daysRemaining: days }));
    expect(n?.kind).toBe('expiring');
    expect(n?.daysRemaining).toBe(days);
  });

  it('returns null with 8 days left', () => {
    expect(getBillingNotice(activeSubscription({ daysRemaining: 8 }))).toBeNull();
  });

  it('returns null for an active plan without daysRemaining', () => {
    expect(getBillingNotice(activeSubscription({ daysRemaining: null }))).toBeNull();
  });
});

describe('isBillingRoute', () => {
  it('matches the billing page and its subroutes only', () => {
    expect(isBillingRoute('/settings/billing')).toBe(true);
    expect(isBillingRoute('/settings/billing/return')).toBe(true);
    expect(isBillingRoute('/settings/billingx')).toBe(false);
    expect(isBillingRoute('/settings/users')).toBe(false);
    expect(isBillingRoute('/inbox')).toBe(false);
  });
});

describe('dismissKey', () => {
  it('combines user and kind', () => {
    expect(dismissKey('u1', 'expired')).toBe('u1:expired');
  });
});
