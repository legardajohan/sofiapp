import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { Tenant } from '../tenant/tenant.model.js';
import { isTenantEnabled } from './tenant-enablement.service.js';
import { createTenantWithPrincipal, setSubscriptionState } from './billing.test-helpers.js';

const NOW = new Date('2026-06-01T12:00:00.000Z');
const FUTURE = new Date(NOW.getTime() + 86_400_000);
const PAST = new Date(NOW.getTime() - 86_400_000);

describe('isTenantEnabled (ADR 0025 §2)', () => {
  it('no subscription document (sin_plan) → false', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });

  it('estado sin_plan → false', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await setSubscriptionState(tenantId, { estado: 'sin_plan', vigenciaHasta: null });
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });

  it('vencida with a future date → false', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await setSubscriptionState(tenantId, { estado: 'vencida', vigenciaHasta: FUTURE });
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });

  it('activa with a past date → false', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: PAST });
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });

  it('activa with vigenciaHasta null → false', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: null });
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });

  it('vigenciaHasta equal to now → false (exact boundary)', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: NOW });
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });

  it.each(['activo', 'prueba'] as const)('current subscription + %s tenant → true', async (status) => {
    const { tenantId } = await createTenantWithPrincipal(status);
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: FUTURE });
    expect(await isTenantEnabled(tenantId, NOW)).toBe(true);
  });

  it('current subscription + suspendido tenant → false', async () => {
    const { tenantId } = await createTenantWithPrincipal('suspendido');
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: FUTURE });
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });

  it('missing tenant → false (fails closed)', async () => {
    const tenantId = new Types.ObjectId().toHexString();
    await setSubscriptionState(tenantId, { estado: 'activa', vigenciaHasta: FUTURE });
    expect(await Tenant.countDocuments({ _id: tenantId })).toBe(0);
    expect(await isTenantEnabled(tenantId, NOW)).toBe(false);
  });
});
