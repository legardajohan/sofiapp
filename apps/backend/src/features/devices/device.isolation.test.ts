import { randomUUID } from 'crypto';
import { describe, it, expect, vi } from 'vitest';
import { Types } from 'mongoose';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { processPushSendJob } from '../../workers/push.processor.js';
import type { IPushProvider } from '../../integrations/push/push-provider.interface.js';
import { DeviceToken } from './device.model.js';
import { listUserTokens, registerDevice, removeDevice, removeTokens, removeUserDevices } from './device.service.js';

// MOB-02 (CA-11): devices, cleanup and push sending never cross tenants.

const tenantA = new Types.ObjectId().toString();
const tenantB = new Types.ObjectId().toString();
// The same user id in both tenants is the worst case: only the tenantId tells them apart.
const userId = new Types.ObjectId().toString();
const deviceId = randomUUID();
const token = `ExponentPushToken[${randomUUID()}]`;

async function seedBoth(): Promise<void> {
  await registerDevice(tenantA, userId, { deviceId, platform: 'ios', token, appVersion: '1.0.0' });
  await registerDevice(tenantB, userId, { deviceId, platform: 'ios', token, appVersion: '1.0.0' });
}

describe('device_tokens isolation', () => {
  it('the same deviceId and token in A and B are two independent records', async () => {
    await seedBoth();
    expect(await DeviceToken.countDocuments({ deviceId })).toBe(2);
    expect(await listUserTokens(tenantA, userId)).toEqual([token]);
    expect(await listUserTokens(tenantB, userId)).toEqual([token]);
  });

  it('registering in A does not move or touch the token of B', async () => {
    await seedBoth();
    const otherUser = new Types.ObjectId().toString();
    await registerDevice(tenantA, otherUser, { deviceId: randomUUID(), platform: 'ios', token, appVersion: '1.0.0' });
    expect(await listUserTokens(tenantB, userId)).toEqual([token]);
  });

  it('removeDevice, removeUserDevices and removeTokens of A never touch B', async () => {
    await seedBoth();
    await removeDevice(tenantA, userId, deviceId);
    expect(await listUserTokens(tenantB, userId)).toEqual([token]);

    await seedBoth();
    await removeUserDevices(tenantA, userId);
    expect(await listUserTokens(tenantB, userId)).toEqual([token]);

    await seedBoth();
    await removeTokens(tenantA, [token]);
    expect(await listUserTokens(tenantA, userId)).toEqual([]);
    expect(await listUserTokens(tenantB, userId)).toEqual([token]);
  });

  it('a push job of A only reads the tokens of A', async () => {
    // Both enabled (ADR 0025): only the tenantId of the job may decide whose tokens are read.
    await enableTenantForTest(tenantA);
    await enableTenantForTest(tenantB);
    const tokenA = `ExponentPushToken[${randomUUID()}]`;
    const tokenB = `ExponentPushToken[${randomUUID()}]`;
    await registerDevice(tenantA, userId, { deviceId: randomUUID(), platform: 'ios', token: tokenA, appVersion: '1.0.0' });
    await registerDevice(tenantB, userId, { deviceId: randomUUID(), platform: 'ios', token: tokenB, appVersion: '1.0.0' });

    const send = vi.fn<IPushProvider['send']>().mockResolvedValue({ tickets: [], invalidTokens: [] });
    const provider: IPushProvider = { send, checkReceipts: vi.fn() };
    await processPushSendJob(
      { tenantId: tenantA, userId, payload: { type: 'message.new', conversationId: new Types.ObjectId().toString() } },
      provider,
      vi.fn(),
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toEqual([tokenA]);
  });
});
