import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { createPayablePlan, createTenantWithPrincipal, stub } from './billing.test-helpers.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import { PaymentMethod } from './payment-method.model.js';
import { Subscription } from './subscription.model.js';
import {
  getPaymentMethodView,
  removePaymentMethod,
  savePaymentMethod,
} from './payment-method.service.js';
import { ACTOR_IP, DAY_MS, resetStub, saveCard, setActiveSubscription } from './renewal.test-helpers.js';

const noSleep = { sleep: (): Promise<void> => Promise.resolve() };

beforeEach(async () => {
  await asegurarIndicesBilling();
  await PaymentMethod.init();
  resetStub();
  vi.restoreAllMocks();
});

describe('savePaymentMethod — HU-BILL-04', () => {
  it('stores an active card with the minimum fields and the acceptances; the switch does not change (CA 3)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const planId = await createPayablePlan();
    await setActiveSubscription(tenantId, planId, new Date(Date.now() + 20 * DAY_MS));

    const card = await saveCard(tenantId, principalId, 'tok_test_secret_TOKEN_value');
    expect(card).toEqual({
      id: expect.any(String),
      brand: 'VISA',
      last4: '4242',
      expMonth: 12,
      expYear: 2030,
      createdAt: expect.any(String),
    });

    const raw = await PaymentMethod.collection.findOne({ tenantId: new Types.ObjectId(tenantId) });
    expect(raw).toMatchObject({
      status: 'active',
      brand: 'VISA',
      last4: '4242',
      provider: 'wompi',
      type: 'CARD',
      acceptance: {
        recurringVersion: env.LEGAL_RECURRING_VERSION,
        ip: ACTOR_IP,
        wompiAcceptanceToken: 'stub_acceptance_token',
        wompiPersonalDataAuthToken: 'stub_personal_data_token',
      },
    });
    expect(String(raw?.['createdBy'])).toBe(principalId);
    expect(raw?.['acceptance']['acceptedAt']).toBeInstanceOf(Date);
    const dump = JSON.stringify(raw);
    expect(dump).not.toContain('tok_test_secret_TOKEN_value');
    expect(dump).not.toContain('424242');
    expect(raw).not.toHaveProperty('bin');
    expect(raw).not.toHaveProperty('cardHolder');

    const sub = await Subscription.findOne({ tenantId }).lean();
    expect(sub?.renovacionAutomatica).toBe(false);
  });

  it('a second card replaces the first one (CA 4)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const first = await saveCard(tenantId, principalId);
    const second = await saveCard(tenantId, principalId);
    const docs = await PaymentMethod.find({ tenantId }).lean();
    expect(docs).toHaveLength(2);
    const old = docs.find((d) => d._id.toString() === first.id);
    expect(old?.status).toBe('removed');
    expect(old?.removedAt).toBeInstanceOf(Date);
    expect(String(old?.removedBy)).toBe(principalId);
    expect(docs.find((d) => d._id.toString() === second.id)?.status).toBe('active');
  });

  it('two concurrent saves never leave two active cards (CA 4)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const results = await Promise.allSettled([
      saveCard(tenantId, principalId),
      saveCard(tenantId, principalId),
    ]);
    expect(results.some((r) => r.status === 'fulfilled')).toBe(true);
    for (const r of results) {
      if (r.status === 'rejected') expect(r.reason).toMatchObject({ statusCode: 409 });
    }
    expect(await PaymentMethod.countDocuments({ tenantId, status: 'active' })).toBe(1);
  });

  it('an old recurring version → 409 without calling the provider (CA 5)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const spy = vi.spyOn(stub(), 'createPaymentSource');
    await expect(
      savePaymentMethod(
        tenantId,
        { userId: principalId, ip: ACTOR_IP },
        { cardToken: 'tok_test_1', recurringAuthorizationVersion: '2020-01' },
        noSleep,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(spy).not.toHaveBeenCalled();
  });

  it('a token of the other environment → 400 without calling the provider (CA 5)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const spy = vi.spyOn(stub(), 'createPaymentSource');
    await expect(saveCard(tenantId, principalId, 'tok_prod_1')).rejects.toMatchObject({ statusCode: 400 });
    expect(spy).not.toHaveBeenCalled();
  });

  it('Amex → 422 and nothing stored; provider 422 → 422 with our message (CA 5)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    await expect(saveCard(tenantId, principalId, 'tok_test_amex_1')).rejects.toMatchObject({
      statusCode: 422,
      message: 'Solo aceptamos tarjetas Visa o Mastercard',
    });
    await expect(saveCard(tenantId, principalId, 'tok_test_invalid_1')).rejects.toMatchObject({
      statusCode: 422,
      message: 'No pudimos validar tu tarjeta. Revisa los datos o usa otra',
    });
    expect(await PaymentMethod.countDocuments({ tenantId })).toBe(0);
  });

  it('PENDING → AVAILABLE on the second poll is stored (CA 6)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const s = stub();
    let polls = 0;
    const original = s.getPaymentSource.bind(s);
    vi.spyOn(s, 'getPaymentSource').mockImplementation(async (id) => {
      polls += 1;
      if (polls === 2) s.setPaymentSourceStatus(id, 'AVAILABLE');
      return original(id);
    });
    const card = await saveCard(tenantId, principalId, 'tok_test_pending_1');
    expect(card.last4).toBe('4242');
  });

  it('PENDING → DECLINED → 422; PENDING for 10 s → 422 without a document (CA 6)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const s = stub();
    const original = s.getPaymentSource.bind(s);
    vi.spyOn(s, 'getPaymentSource').mockImplementation(async (id) => {
      s.setPaymentSourceStatus(id, 'DECLINED');
      return original(id);
    });
    await expect(saveCard(tenantId, principalId, 'tok_test_pending_2')).rejects.toMatchObject({
      statusCode: 422,
    });
    vi.restoreAllMocks();

    let clock = 0;
    const sleep = vi.fn((ms: number) => {
      clock += ms;
      return Promise.resolve();
    });
    await expect(
      savePaymentMethod(
        tenantId,
        { userId: principalId, ip: ACTOR_IP },
        { cardToken: 'tok_test_pending_3', recurringAuthorizationVersion: env.LEGAL_RECURRING_VERSION },
        { sleep, now: () => clock },
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      message: 'Tu banco pide una verificación adicional que aún no admitimos. Prueba con otra tarjeta',
    });
    expect(sleep).toHaveBeenCalledTimes(5);
    expect(await PaymentMethod.countDocuments({ tenantId })).toBe(0);
  });

  it('logs carry neither the token, the e-mail nor the Wompi id (CA 22)', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const calls: unknown[] = [];
    for (const level of ['info', 'warn', 'error'] as const) {
      vi.spyOn(logger, level).mockImplementation((...args: unknown[]) => {
        calls.push(args);
      });
    }
    await saveCard(tenantId, principalId, 'tok_test_LOGGED_TOKEN');
    const source = await PaymentMethod.findOne({ tenantId }).lean();
    const dump = JSON.stringify(calls);
    expect(calls.length).toBeGreaterThan(0);
    expect(dump).not.toContain('tok_test_LOGGED_TOKEN');
    expect(dump).not.toContain('@');
    expect(dump).not.toContain(`"${source?.providerPaymentSourceId}"`);
  });
});

describe('getPaymentMethodView / removePaymentMethod — HU-BILL-04 (CA 7)', () => {
  it('view: the card or null, the legal documents, never tokens', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const empty = await getPaymentMethodView(tenantId);
    expect(empty).toEqual({
      card: null,
      legal: {
        recurring: { url: env.LEGAL_RECURRING_URL, version: env.LEGAL_RECURRING_VERSION },
        wompi: { termsUrl: 'http://localhost/stub-terminos', personalDataUrl: 'http://localhost/stub-politica' },
      },
    });
    await saveCard(tenantId, principalId);
    const view = await getPaymentMethodView(tenantId);
    expect(view.card?.last4).toBe('4242');
    expect(JSON.stringify(view)).not.toContain('stub_acceptance_token');
  });

  it('view: wompi is null when Wompi fails, without breaking the read', async () => {
    const { tenantId } = await createTenantWithPrincipal();
    vi.spyOn(stub(), 'obtenerTokensAceptacion').mockRejectedValue(new Error('down'));
    expect((await getPaymentMethodView(tenantId)).legal.wompi).toBeNull();
  });

  it('remove: card removed and switch off in one go; without a card → 404', async () => {
    const { tenantId, principalId } = await createTenantWithPrincipal();
    const planId = await createPayablePlan();
    await setActiveSubscription(tenantId, planId, new Date(Date.now() + 20 * DAY_MS), {
      renovacionAutomatica: true,
    });
    await saveCard(tenantId, principalId);
    await removePaymentMethod(tenantId, principalId);
    expect(await PaymentMethod.countDocuments({ tenantId, status: 'active' })).toBe(0);
    expect((await Subscription.findOne({ tenantId }).lean())?.renovacionAutomatica).toBe(false);
    await expect(removePaymentMethod(tenantId, principalId)).rejects.toMatchObject({ statusCode: 404 });
  });
});
