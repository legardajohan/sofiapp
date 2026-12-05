import { beforeEach, describe, expect, it } from 'vitest';
import { saveFiscalProfile } from './billing-fiscal-profile.service.js';
import { createPayablePlan, createTenantWithPrincipal, validProfile } from './billing.test-helpers.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import { setAutoRenew } from './auto-renew.service.js';
import { removePaymentMethod } from './payment-method.service.js';
import { PaymentMethod } from './payment-method.model.js';
import { Subscription } from './subscription.model.js';
import { DAY_MS, renewalReadyTenant, resetStub, saveCard, setActiveSubscription } from './renewal.test-helpers.js';

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetStub();
});

const inTwentyDays = (): Date => new Date(Date.now() + 20 * DAY_MS);

describe('setAutoRenew — HU-BILL-04 (CA 8)', () => {
  it('turning on without a card → 409', async () => {
    const t = await renewalReadyTenant(inTwentyDays(), { card: false, autoRenew: false });
    await expect(setAutoRenew(t.tenantId, true)).rejects.toMatchObject({
      statusCode: 409,
      message: 'Guarda una tarjeta para activar el cobro automático',
    });
  });

  it('turning on with sin_plan → 409', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    await saveFiscalProfile(tenantId, validProfile());
    await saveCard(tenantId, principalId);
    await expect(setAutoRenew(tenantId, true)).rejects.toMatchObject({
      statusCode: 409,
      message: 'Necesitas un plan para activar el cobro automático',
    });
  });

  it('turning on without a fiscal profile → 409', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const planId = await createPayablePlan();
    await setActiveSubscription(tenantId, planId, inTwentyDays());
    await saveCard(tenantId, principalId);
    await expect(setAutoRenew(tenantId, true)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('with everything in order it turns on and answers with autoRenew: true; off always works', async () => {
    const t = await renewalReadyTenant(inTwentyDays(), { autoRenew: false });
    const on = await setAutoRenew(t.tenantId, true);
    expect(on.autoRenew).toBe(true);
    expect(on.renovacionAutomatica).toBe(true);
    const off = await setAutoRenew(t.tenantId, false);
    expect(off.autoRenew).toBe(false);
    const { tenantId } = await createTenantWithPrincipal();
    expect((await setAutoRenew(tenantId, false)).autoRenew).toBe(false);
  });

  it('a concurrent card DELETE and switch PATCH never end with the switch on and no card', async () => {
    for (let i = 0; i < 5; i += 1) {
      const t = await renewalReadyTenant(inTwentyDays(), { autoRenew: false });
      await Promise.allSettled([
        removePaymentMethod(t.tenantId, t.principalId),
        setAutoRenew(t.tenantId, true),
      ]);
      const sub = await Subscription.findOne({ tenantId: t.tenantId }).lean();
      const active = await PaymentMethod.countDocuments({ tenantId: t.tenantId, status: 'active' });
      expect(sub?.renovacionAutomatica && active === 0).toBe(false);
    }
  });
});
