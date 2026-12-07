import { randomUUID } from 'crypto';
import { describe, it, expect } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { revokeUserSessions } from '../auth/session.service.js';
import { DeviceToken } from './device.model.js';
import { listUserTokens, registerDevice, removeTokens } from './device.service.js';

// MOB-02: cleanup on session revocation (CA-5) and token helpers used by the push worker.

function dto(): { deviceId: string; platform: 'android'; token: string; appVersion: string } {
  return { deviceId: randomUUID(), platform: 'android', token: `ExponentPushToken[${randomUUID()}]`, appVersion: '1.0.0' };
}

describe('revokeUserSessions drops the user devices (CA-5)', () => {
  it('removes every device of the user and keeps the other users', async () => {
    const tenantId = new Types.ObjectId().toString();
    const userId = new Types.ObjectId().toString();
    const otherId = new Types.ObjectId().toString();
    await registerDevice(tenantId, userId, dto());
    await registerDevice(tenantId, userId, dto());
    await registerDevice(tenantId, otherId, dto());

    await revokeUserSessions(tenantId, userId);

    expect(await listUserTokens(tenantId, userId)).toEqual([]);
    expect(await listUserTokens(tenantId, otherId)).toHaveLength(1);
  });

  it('takes part in the caller transaction: an aborted transaction keeps the devices', async () => {
    const tenantId = new Types.ObjectId().toString();
    const userId = new Types.ObjectId().toString();
    await registerDevice(tenantId, userId, dto());
    // Make sure the collection exists before the transaction (no implicit create inside it).
    await DeviceToken.createCollection();

    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      await revokeUserSessions(tenantId, userId, session);
      await session.abortTransaction();
    } finally {
      await session.endSession();
    }
    expect(await listUserTokens(tenantId, userId)).toHaveLength(1);
  });
});

describe('removeTokens / listUserTokens', () => {
  it('removes only the given tokens', async () => {
    const tenantId = new Types.ObjectId().toString();
    const userId = new Types.ObjectId().toString();
    const keep = dto();
    const drop = dto();
    await registerDevice(tenantId, userId, keep);
    await registerDevice(tenantId, userId, drop);

    await removeTokens(tenantId, [drop.token]);
    expect(await listUserTokens(tenantId, userId)).toEqual([keep.token]);
  });

  it('an invalid user id lists nothing', async () => {
    expect(await listUserTokens(new Types.ObjectId().toString(), 'not-an-id')).toEqual([]);
  });
});
