import { describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import { findOneScoped } from '../../repositories/base.repository.js';
import { crearUsuario } from '../users/user.test-helpers.js';
import { RefreshToken } from './refresh-token.model.js';
import {
  hashRefreshToken,
  issueRefreshToken,
  revokeFamily,
  revokeUserRefreshTokens,
  rotateRefreshToken,
  tryVerifyRefreshJwt,
} from './refresh-token.service.js';

// MOB-01, CA-11: refresh tokens never cross tenants.
describe('refresh tokens — multi-tenant isolation', () => {
  it('a refresh of tenant A is not found with the tenantId of B', async () => {
    const tenantA = new Types.ObjectId().toString();
    const tenantB = new Types.ObjectId().toString();
    const u = await crearUsuario(tenantA);
    const token = await issueRefreshToken(tenantA, u.id, { deviceId: 'd', platform: 'ios' });
    const tokenHash = hashRefreshToken(token);

    expect(await findOneScoped(RefreshToken, tenantB, { tokenHash }).lean()).toBeNull();
    expect(await findOneScoped(RefreshToken, tenantA, { tokenHash }).lean()).not.toBeNull();
  });

  it('revoking by user or family in B does not touch documents of A', async () => {
    const tenantA = new Types.ObjectId().toString();
    const tenantB = new Types.ObjectId().toString();
    const u = await crearUsuario(tenantA);
    const token = await issueRefreshToken(tenantA, u.id, { deviceId: 'd', platform: 'android' });
    const claims = tryVerifyRefreshJwt(token);
    expect(claims).not.toBeNull();

    await revokeUserRefreshTokens(tenantB, u.id);
    await revokeFamily(tenantB, claims!.fam);

    expect(await RefreshToken.countDocuments({ tenantId: tenantA, revokedAt: null })).toBe(1);
    await expect(rotateRefreshToken(token)).resolves.toMatchObject({ tenantId: tenantA });
  });

  it('the tenant always comes from the signed token: rotation stays in A', async () => {
    const tenantA = new Types.ObjectId().toString();
    const u = await crearUsuario(tenantA);
    const token = await issueRefreshToken(tenantA, u.id, { deviceId: 'd', platform: 'ios' });
    const rotation = await rotateRefreshToken(token);
    expect(rotation.tenantId).toBe(tenantA);
    expect(await RefreshToken.countDocuments({ tenantId: { $ne: new Types.ObjectId(tenantA) } })).toBe(0);
  });
});
