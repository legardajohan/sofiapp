import { describe, expect, it } from 'vitest';
import { DOWNGRADE_REASON, canUpgrade, isCurrent, lowerTierReasons, renewableSelection } from './plan-eligibility.js';
import type { ICatalogPlan, ISubscription } from '../types/index.js';

const NOW = new Date('2026-11-30T12:00:00Z');
const price = {
  totalCop: '119000.00',
  baseCop: '100000.00',
  vatCop: '19000.00',
  monthlyEquivalentCop: '119000.00',
  savingsPct: null,
};

function plan(id: string, tier: number | null, prices: ICatalogPlan['prices'] = { mensual: price }): ICatalogPlan {
  return {
    id,
    name: id,
    description: null,
    tier,
    featured: false,
    limits: { users: 1, admins: 1, messagesPerMonth: 1, leads: 1, campaignsPerMonth: 1 },
    profileCount: 0,
    prices,
  };
}

function sub(overrides: Partial<ISubscription> = {}): ISubscription {
  return {
    estado: 'activa',
    planId: 'p2',
    planName: 'p2',
    periodo: 'trimestral',
    vigenciaDesde: '2026-11-01T00:00:00Z',
    vigenciaHasta: '2027-02-01T00:00:00Z',
    origen: 'pago',
    pendingReactivation: false,
    plan: plan('p2', 2),
    daysRemaining: 63,
    autoRenew: false,
    renewal: {
      nextChargeAt: null,
      nextChargeAmountCop: null,
      inProgress: false,
      lastFailure: null,
      issue: null,
      cardExpiresBeforeNextCharge: false,
    },
    ...overrides,
  };
}

const CATALOG = [plan('p1', 1), plan('p2', 2), plan('p3', 3), plan('legacy', null)];

describe('isCurrent', () => {
  it('needs activa and a future end', () => {
    expect(isCurrent(sub(), NOW)).toBe(true);
    expect(isCurrent(sub({ vigenciaHasta: '2026-11-01T00:00:00Z' }), NOW)).toBe(false);
    expect(isCurrent(sub({ estado: 'vencida' }), NOW)).toBe(false);
  });
});

describe('lowerTierReasons', () => {
  it('flags only lower tiers while current', () => {
    expect(lowerTierReasons(CATALOG, sub(), NOW)).toEqual({ p1: DOWNGRADE_REASON });
  });

  it('flags nothing without a current subscription or a tier', () => {
    expect(lowerTierReasons(CATALOG, undefined, NOW)).toEqual({});
    expect(lowerTierReasons(CATALOG, sub({ estado: 'vencida' }), NOW)).toEqual({});
    expect(lowerTierReasons(CATALOG, sub({ plan: plan('p2', null) }), NOW)).toEqual({});
  });
});

describe('canUpgrade', () => {
  it('is true only when a higher tier exists', () => {
    expect(canUpgrade(CATALOG, sub())).toBe(true);
    expect(canUpgrade([plan('p1', 1), plan('p2', 2)], sub())).toBe(false);
    expect(canUpgrade(CATALOG, sub({ plan: null }))).toBe(false);
  });
});

describe('renewableSelection', () => {
  it('uses the contracted period when it has a price', () => {
    const catalog = [plan('p2', 2, { mensual: price, trimestral: price })];
    expect(renewableSelection(catalog, sub())).toEqual({ planId: 'p2', period: 'trimestral' });
  });

  it('falls back to the first priced period', () => {
    expect(renewableSelection([plan('p2', 2, { anual: price, semestral: price })], sub())).toEqual({
      planId: 'p2',
      period: 'semestral',
    });
  });

  it('is null when the plan is not payable', () => {
    expect(renewableSelection([plan('p1', 1)], sub())).toBeNull();
  });
});
