import { describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import { crearUsuario } from '../users/user.test-helpers.js';
import { RefreshToken } from './refresh-token.model.js';
import { issueRefreshToken, rotateRefreshToken } from './refresh-token.service.js';
import { revokeUserSessions } from './session.service.js';

// MOB-01: rotation race and revocation through ADR 0016.
describe('refresh-token.service', () => {
  it('two concurrent rotations of the same token leave no live session', async () => {
    for (let round = 0; round < 5; round += 1) {
      const tenantId = new Types.ObjectId().toString();
      const u = await crearUsuario(tenantId);
      const token = await issueRefreshToken(tenantId, u.id, { deviceId: 'd-1', platform: 'ios' });

      const results = await Promise.allSettled([rotateRefreshToken(token), rotateRefreshToken(token)]);
      // The loser is a reuse; the winner may also get 401 if the family died before it finished.
      expect(results.filter((r) => r.status === 'rejected').length).toBeGreaterThanOrEqual(1);

      const live = await RefreshToken.countDocuments({ tenantId, revokedAt: null, usedAt: null });
      expect(live).toBe(0);
    }
  });

  it('revokeUserSessions revokes every refresh token of the user, only that user', async () => {
    const tenantId = new Types.ObjectId().toString();
    const u = await crearUsuario(tenantId);
    const other = await crearUsuario(tenantId);
    await issueRefreshToken(tenantId, u.id, { deviceId: 'a', platform: 'ios' });
    await issueRefreshToken(tenantId, u.id, { deviceId: 'b', platform: 'android' });
    const otherToken = await issueRefreshToken(tenantId, other.id, { deviceId: 'c', platform: 'ios' });

    await revokeUserSessions(tenantId, u.id);

    expect(await RefreshToken.countDocuments({ tenantId, userId: u.id, revokedAt: null })).toBe(0);
    await expect(rotateRefreshToken(otherToken)).resolves.toMatchObject({ tenantId });
  });
});
