import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { Job } from 'bullmq';

const { reanudarFlujoMock } = vi.hoisted(() => ({ reanudarFlujoMock: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../flow/flow.runtime.service.js', () => ({ reanudarFlujo: reanudarFlujoMock }));
vi.mock('../flow/flow.reminder.service.js', () => ({
  enviarRecordatorio: vi.fn(),
  ejecutarBarridoRecordatorios: vi.fn(),
}));

import app from '../../app.js';
import { Tenant } from '../tenant/tenant.model.js';
import { processFlowRuntimeJob } from '../../workers/flow-runtime.processor.js';
import { isTenantEnabled } from './tenant-enablement.service.js';
import { activateSubscriptionManually } from './subscription.service.js';
import {
  cookie,
  createPayablePlan,
  createTenantWithPrincipal,
  enableTenantForTest,
  setSubscriptionState,
} from './billing.test-helpers.js';
import type { TenantWithPrincipal } from './billing.test-helpers.js';

const getTags = (t: TenantWithPrincipal) => request(app).get('/api/tags').set(cookie(t.token));
const resumeJob = (tenantId: string): Job =>
  ({ id: '1', name: 'resume', data: { tipo: 'resume', tenantId, clienteId: 'c1', token: 'tok' } }) as unknown as Job;

describe('tenant enablement — isolation (A blocked, B enabled)', () => {
  let a: TenantWithPrincipal;
  let b: TenantWithPrincipal;

  beforeEach(async () => {
    reanudarFlujoMock.mockClear();
    a = await createTenantWithPrincipal('activo');
    b = await createTenantWithPrincipal('activo');
    await enableTenantForTest(b.tenantId);
  });

  it('GET /api/tags is 402 for A and 200 for B', async () => {
    expect((await getTags(a)).status).toBe(402);
    expect((await getTags(b)).status).toBe(200);
  });

  it('activating A does not change B, and suspending B does not block A', async () => {
    const planId = await createPayablePlan();
    await activateSubscriptionManually(a.tenantId, planId, 'mensual', a.principalId);
    expect((await getTags(a)).status).toBe(200);
    expect((await getTags(b)).status).toBe(200);

    await Tenant.updateOne({ _id: b.tenantId }, { $set: { estado: 'suspendido' } });
    expect((await getTags(b)).status).toBe(402);
    expect((await getTags(a)).status).toBe(200);
  });

  it('isTenantEnabled(A) does not change when B changes state', async () => {
    expect(await isTenantEnabled(a.tenantId)).toBe(false);
    await setSubscriptionState(b.tenantId, { estado: 'vencida', vigenciaHasta: null });
    await Tenant.updateOne({ _id: b.tenantId }, { $set: { estado: 'suspendido' } });
    expect(await isTenantEnabled(a.tenantId)).toBe(false);
  });

  it("B's subscription never enables A (A has no document of its own)", async () => {
    expect(await isTenantEnabled(b.tenantId)).toBe(true);
    expect(await isTenantEnabled(a.tenantId)).toBe(false);
  });

  it('worker: the flow-runtime job of A is dropped and the one of B runs', async () => {
    await processFlowRuntimeJob(resumeJob(a.tenantId));
    expect(reanudarFlujoMock).not.toHaveBeenCalled();
    await processFlowRuntimeJob(resumeJob(b.tenantId));
    expect(reanudarFlujoMock).toHaveBeenCalledTimes(1);
    expect(reanudarFlujoMock).toHaveBeenCalledWith(b.tenantId, 'c1', 'tok');
  });
});
