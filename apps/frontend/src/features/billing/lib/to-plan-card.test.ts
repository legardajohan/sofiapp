import { describe, it, expect } from 'vitest';
import { catalogPlanToCardData } from './to-plan-card.js';
import type { ICatalogPlan } from '../types/index.js';

const plan: ICatalogPlan = {
  id: 'c1',
  name: 'Pro',
  description: null,
  tier: 2,
  featured: true,
  limits: { users: 5, admins: 2, messagesPerMonth: 1000, leads: 500, campaignsPerMonth: 3 },
  profileCount: 3,
  prices: {
    mensual: {
      totalCop: '119000',
      baseCop: '100000',
      vatCop: '19000',
      monthlyEquivalentCop: '119000.00',
      savingsPct: null,
    },
    anual: {
      totalCop: '1142400',
      baseCop: '960000',
      vatCop: '182400',
      monthlyEquivalentCop: '95200.00',
      savingsPct: 20,
    },
  },
};

describe('catalogPlanToCardData', () => {
  it('maps prices, hiding the monthly equivalent of monthly', () => {
    const { prices } = catalogPlanToCardData(plan);
    expect(prices.mensual).toEqual({ totalCop: '119000', monthlyEquivalentCop: null, savingsPct: null });
    expect(prices.anual).toEqual({ totalCop: '1142400', monthlyEquivalentCop: '95200.00', savingsPct: 20 });
    expect(prices.trimestral).toBeUndefined();
  });

  it('maps the six capabilities, admins and profiles included', () => {
    const { capabilities } = catalogPlanToCardData(plan);
    expect(capabilities).toEqual({
      users: 5,
      admins: 2,
      messagesPerMonth: 1000,
      leads: 500,
      campaignsPerMonth: 3,
      profiles: 3,
    });
  });

  it('omits profiles when the plan has none', () => {
    const { capabilities } = catalogPlanToCardData({ ...plan, profileCount: 0 });
    expect(capabilities).not.toHaveProperty('profiles');
  });

  it('carries identity and featured', () => {
    expect(catalogPlanToCardData(plan)).toMatchObject({ id: 'c1', name: 'Pro', featured: true });
  });
});
