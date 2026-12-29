import { createHmac } from 'crypto';
import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockAdd } = vi.hoisted(() => ({ mockAdd: vi.fn() }));
vi.mock('../../config/queues.js', async (original) => ({
  ...(await original<typeof import('../../config/queues.js')>()),
  channelConnectionQueue: { add: mockAdd },
}));

import app from '../../app.js';
import { env } from '../../config/env.js';
import { MetaIntegration } from '../channel/channel.model.js';

const tenantA = new Types.ObjectId();
const tenantB = new Types.ObjectId();
const TIME = 1767000000;

function sign(body: string): string {
  return `sha256=${createHmac('sha256', env.META_APP_SECRET ?? '').update(body).digest('hex')}`;
}

async function post(entryId: string, value: unknown, signature?: string): Promise<number> {
  const body = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{ id: entryId, time: TIME, changes: [{ field: 'account_update', value }] }],
  });
  const res = await request(app)
    .post('/api/webhooks/whatsapp')
    .set('Content-Type', 'application/json')
    .set('X-Hub-Signature-256', signature ?? sign(body))
    .send(body);
  return res.status;
}

describe('account_update webhook', () => {
  beforeEach(async () => {
    mockAdd.mockReset().mockResolvedValue(undefined);
    await MetaIntegration.deleteMany({});
    await MetaIntegration.create(
      [
        [tenantA, 'waba-1', 'p-1'],
        [tenantB, 'waba-2', 'p-2'],
      ].map(([tenantId, wabaId, phoneNumberId]) => ({
        tenantId,
        canal: 'whatsapp',
        wabaId,
        phoneNumberId,
        accessTokenEnc: 'x',
      })),
    );
  });

  it('a partner event goes to the company of waba_info, not to entry.id', async () => {
    expect(
      await post('partner-business', { event: 'PARTNER_REMOVED', waba_info: { waba_id: 'waba-1' } }),
    ).toBe(200);
    await vi.waitFor(() => expect(mockAdd).toHaveBeenCalledTimes(1));
    expect(mockAdd).toHaveBeenCalledWith(
      'account-update',
      { tenantId: tenantA.toString(), event: 'PARTNER_REMOVED' },
      expect.objectContaining({ jobId: `account-update-${tenantA.toString()}-PARTNER_REMOVED-${TIME}` }),
    );
  });

  it('an account event uses entry.id and reaches every company in a shared WABA', async () => {
    await MetaIntegration.updateOne({ tenantId: tenantB }, { $set: { wabaId: 'waba-1' } });
    await post('waba-1', { event: 'ACCOUNT_DELETED' });
    await vi.waitFor(() => expect(mockAdd).toHaveBeenCalledTimes(2));
  });

  it("ignores another partner's app, unknown accounts and bad signatures", async () => {
    await post('partner-business', {
      event: 'PARTNER_APP_UNINSTALLED',
      waba_info: { waba_id: 'waba-1', partner_app_id: 'another-app' },
    });
    await post('waba-unknown', { event: 'ACCOUNT_DELETED' });
    expect(await post('waba-1', { event: 'ACCOUNT_DELETED' }, 'sha256=bad')).toBe(403);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(mockAdd).not.toHaveBeenCalled();
  });
});
