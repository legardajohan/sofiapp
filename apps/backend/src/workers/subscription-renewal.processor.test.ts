import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import * as renewal from '../features/billing/renewal.service.js';
import { asegurarIndicesBilling } from '../features/billing/billing.fixtures.js';
import { stub } from '../features/billing/billing.test-helpers.js';
import { DAY_MS, renewalReadyTenant, resetStub } from '../features/billing/renewal.test-helpers.js';
import { processRenewalChargeJob, processRenewalSweepJob } from './subscription-renewal.processor.js';

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetStub();
  vi.restoreAllMocks();
});

describe('HU-BILL-04 — subscription-renewal processor', () => {
  it('the sweep enqueues through the injected queue and the charge job charges', async () => {
    const t = await renewalReadyTenant(new Date(Date.now() + 2.5 * DAY_MS));
    const enqueue = vi.fn((): Promise<void> => Promise.resolve());
    const summary = await processRenewalSweepJob(enqueue, { provider: stub() });
    expect(summary).toMatchObject({ enqueued: 1, failed: 0 });
    const [data, jobId] = enqueue.mock.calls[0] as unknown as [
      Parameters<typeof processRenewalChargeJob>[0],
      string,
    ];
    expect(data.tenantId).toBe(t.tenantId);
    expect(jobId).toMatch(/^renewal-[0-9a-f]{24}-\d+-1$/);
    expect(await processRenewalChargeJob(data, { provider: stub() })).toBe('charged');
  });

  it('never throws, even on an unexpected error (a BullMQ retry would be a second charge)', async () => {
    vi.spyOn(renewal, 'chargeRenewal').mockRejectedValue(new Error('boom'));
    await expect(
      processRenewalChargeJob({
        tenantId: new Types.ObjectId().toHexString(),
        subscriptionId: new Types.ObjectId().toHexString(),
        renewalFor: new Date().toISOString(),
        attempt: 1,
      }),
    ).resolves.toBe('error');
  });
});
