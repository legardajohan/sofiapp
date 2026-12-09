import { describe, expect, it } from 'vitest';
import {
  getAutoRenewAvailability,
  getNextChargeText,
  getRenewalNotices,
  isSectionVisible,
} from './auto-renew.js';
import { EMPTY_RENEWAL, activeSubscription } from '../billing.test-fixtures.js';

const FAILURE = { attempt: 1 as const, failedAt: '2026-12-01T00:00:00Z', retryAt: '2026-12-02T00:00:00Z' };

describe('getAutoRenewAvailability', () => {
  it.each([
    [{ autoRenew: false, hasCard: false, fiscalComplete: true }, { canToggle: false, block: 'no-card' }],
    [{ autoRenew: false, hasCard: true, fiscalComplete: false }, { canToggle: false, block: 'fiscal-incomplete' }],
    [{ autoRenew: false, hasCard: true, fiscalComplete: true }, { canToggle: true, block: null }],
    [{ autoRenew: true, hasCard: false, fiscalComplete: false }, { canToggle: true, block: null }],
  ])('%j -> %j', (input, expected) => {
    expect(getAutoRenewAvailability(input)).toEqual(expected);
  });
});

describe('getRenewalNotices', () => {
  const sub = (autoRenew: boolean, renewal: Partial<typeof EMPTY_RENEWAL>, estado: 'activa' | 'vencida' = 'activa') =>
    activeSubscription({ autoRenew, estado, renewal: { ...EMPTY_RENEWAL, ...renewal } });

  it('is empty when the subscription is not active', () => {
    expect(getRenewalNotices(sub(true, { lastFailure: FAILURE }, 'vencida'))).toEqual([]);
  });

  it('issue wins over failed', () => {
    const kinds = getRenewalNotices(sub(true, { issue: 'price_missing', lastFailure: FAILURE })).map((n) => n.kind);
    expect(kinds).toEqual(['issue']);
  });

  it('failed only shows with the switch on', () => {
    expect(getRenewalNotices(sub(false, { lastFailure: FAILURE }))).toEqual([]);
    expect(getRenewalNotices(sub(true, { lastFailure: FAILURE })).map((n) => n.kind)).toEqual(['failed']);
  });

  it('keeps the order issue, failed, in-progress, card-expiring', () => {
    const notices = getRenewalNotices(sub(true, { issue: 'plan_inactive', inProgress: true, cardExpiresBeforeNextCharge: true }));
    expect(notices.map((n) => n.kind)).toEqual(['issue', 'in-progress', 'card-expiring']);
  });

  it('in-progress and card-expiring do not depend on the switch', () => {
    const kinds = getRenewalNotices(sub(false, { inProgress: true, cardExpiresBeforeNextCharge: true })).map((n) => n.kind);
    expect(kinds).toEqual(['in-progress', 'card-expiring']);
  });
});

describe('getNextChargeText', () => {
  const now = new Date('2026-12-05T00:00:00Z');
  const sub = (autoRenew: boolean, renewal: Partial<typeof EMPTY_RENEWAL>) =>
    activeSubscription({ autoRenew, renewal: { ...EMPTY_RENEWAL, nextChargeAt: '2026-12-10T00:00:00Z', ...renewal } });

  it('schedules a future charge with its amount', () => {
    expect(getNextChargeText(sub(true, { nextChargeAmountCop: '321300.00' }), now)).toEqual({
      kind: 'scheduled',
      at: '2026-12-10T00:00:00Z',
      amountCop: '321300.00',
    });
  });

  it('a past date without failure is imminent', () => {
    expect(getNextChargeText(sub(true, { nextChargeAt: '2026-12-04T00:00:00Z' }), now)).toEqual({ kind: 'imminent' });
  });

  it('a past date with a failure says nothing', () => {
    expect(getNextChargeText(sub(true, { nextChargeAt: '2026-12-04T00:00:00Z', lastFailure: FAILURE }), now)).toBeNull();
  });

  it('says nothing with the switch off', () => {
    expect(getNextChargeText(sub(false, {}), now)).toBeNull();
  });
});

describe('isSectionVisible', () => {
  it('shows with an active plan or with a card', () => {
    expect(isSectionVisible(activeSubscription(), false)).toBe(true);
    expect(isSectionVisible(activeSubscription({ estado: 'vencida' }), true)).toBe(true);
    expect(isSectionVisible(activeSubscription({ estado: 'vencida' }), false)).toBe(false);
    expect(isSectionVisible(undefined, false)).toBe(false);
  });
});
