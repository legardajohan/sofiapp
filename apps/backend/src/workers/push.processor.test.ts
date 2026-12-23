import { randomUUID } from 'crypto';
import { describe, it, expect, vi } from 'vitest';
import { Types } from 'mongoose';
import { Tenant } from '../features/tenant/tenant.model.js';
import { Cliente } from '../features/cliente/cliente.model.js';
import { enableTenantForTest } from '../features/billing/billing.test-helpers.js';
import { listUserTokens, registerDevice } from '../features/devices/device.service.js';
import type { IPushProvider, IPushSendResult } from '../integrations/push/push-provider.interface.js';
import { processPushReceiptsJob, processPushSendJob } from './push.processor.js';

// MOB-02 (CA-9, CA-10): push worker with a fake provider.

/** An enabled tenant (current plan) unless told otherwise (ADR 0025 §2). */
async function tenant(kind: 'enabled' | 'suspended' | 'no-plan' = 'enabled'): Promise<string> {
  const id = new Types.ObjectId();
  if (kind === 'no-plan') {
    await Tenant.create({ _id: id, nombre: 'T', slug: `t-${id.toString()}`, contacto: { email: 'a@e.com', telefono: '1' }, estado: 'prueba' });
    return id.toString();
  }
  await enableTenantForTest(id.toString());
  if (kind === 'suspended') await Tenant.updateOne({ _id: id }, { $set: { estado: 'suspendido' } });
  return id.toString();
}

async function device(tenantId: string, userId: string): Promise<string> {
  const token = `ExponentPushToken[${randomUUID()}]`;
  await registerDevice(tenantId, userId, { deviceId: randomUUID(), platform: 'android', token, appVersion: '1.0.0' });
  return token;
}

function fakeProvider(result: Partial<IPushSendResult> = {}): IPushProvider & {
  send: ReturnType<typeof vi.fn>;
  checkReceipts: ReturnType<typeof vi.fn>;
} {
  return {
    send: vi.fn().mockResolvedValue({ tickets: [], invalidTokens: [], ...result }),
    checkReceipts: vi.fn().mockResolvedValue({ invalidTokens: [] }),
  };
}

const conversationId = new Types.ObjectId().toString();

describe('processPushSendJob', () => {
  it('sends to every device of the user with only type + conversationId', async () => {
    const tenantId = await tenant();
    const userId = new Types.ObjectId().toString();
    const t1 = await device(tenantId, userId);
    const t2 = await device(tenantId, userId);
    const provider = fakeProvider();

    await processPushSendJob({ tenantId, userId, payload: { type: 'message.new', conversationId } }, provider, vi.fn());

    expect(provider.send).toHaveBeenCalledTimes(1);
    const [tokens, payload] = provider.send.mock.calls[0] as [string[], Record<string, unknown>];
    expect([...tokens].sort()).toEqual([t1, t2].sort());
    expect(payload).toEqual({ type: 'message.new', conversationId, badge: 0 });
  });

  it('sends the badge: conversations assigned to the user with unread messages, in the job tenant only (MOB-08)', async () => {
    const tenantId = await tenant();
    const otherTenant = await tenant();
    const userId = new Types.ObjectId();
    await device(tenantId, userId.toString());
    const cliente = (tid: string, telefono: string, noLeidos: number): Record<string, unknown> => ({
      tenantId: tid,
      asesorId: userId,
      canalOrigen: 'whatsapp',
      metaUserId: telefono,
      telefono,
      noLeidos,
    });
    await Cliente.create([
      cliente(tenantId, '573000000001', 2),
      cliente(tenantId, '573000000002', 1),
      cliente(tenantId, '573000000003', 0),
      cliente(otherTenant, '573000000004', 5),
    ]);
    const provider = fakeProvider();

    await processPushSendJob(
      { tenantId, userId: userId.toString(), payload: { type: 'conversation.assigned', conversationId } },
      provider,
      vi.fn(),
    );

    const [, payload] = provider.send.mock.calls[0] as [string[], Record<string, unknown>];
    expect(payload).toEqual({ type: 'conversation.assigned', conversationId, badge: 2 });
  });

  it('deletes tokens reported as unregistered and schedules the receipts of the accepted ones', async () => {
    const tenantId = await tenant();
    const userId = new Types.ObjectId().toString();
    const good = await device(tenantId, userId);
    const gone = await device(tenantId, userId);
    const provider = fakeProvider({ tickets: [{ token: good, ticketId: 't-1' }], invalidTokens: [gone] });
    const schedule = vi.fn().mockResolvedValue(undefined);

    await processPushSendJob(
      { tenantId, userId, payload: { type: 'conversation.assigned', conversationId } },
      provider,
      schedule,
    );

    expect(await listUserTokens(tenantId, userId)).toEqual([good]);
    expect(schedule).toHaveBeenCalledWith({ tenantId, tickets: [{ token: good, ticketId: 't-1' }] });
  });

  it('a suspended tenant gets no push, even with a current plan (CA-10)', async () => {
    const tenantId = await tenant('suspended');
    const userId = new Types.ObjectId().toString();
    await device(tenantId, userId);
    const provider = fakeProvider();

    await processPushSendJob({ tenantId, userId, payload: { type: 'message.new', conversationId } }, provider, vi.fn());
    expect(provider.send).not.toHaveBeenCalled();
  });

  it('MOB-13 — a due reminder of a tenant that is not enabled reads no token and sends nothing', async () => {
    for (const kind of ['suspended', 'no-plan'] as const) {
      const tenantId = await tenant(kind);
      const userId = new Types.ObjectId().toString();
      await device(tenantId, userId);
      const provider = fakeProvider();
      const pendienteId = new Types.ObjectId().toString();

      await processPushSendJob({ tenantId, userId, payload: { type: 'pendiente.due', pendienteId } }, provider, vi.fn());
      expect(provider.send).not.toHaveBeenCalled();
    }
  });

  it('MOB-13 — a due reminder reaches only the devices of its own tenant', async () => {
    const tenantA = await tenant();
    const tenantB = await tenant();
    const userId = new Types.ObjectId().toString();
    const tokenA = await device(tenantA, userId);
    await device(tenantB, userId);
    const provider = fakeProvider();
    const pendienteId = new Types.ObjectId().toString();

    await processPushSendJob({ tenantId: tenantA, userId, payload: { type: 'pendiente.due', pendienteId } }, provider, vi.fn());

    const [tokens, payload] = provider.send.mock.calls[0] as [string[], Record<string, unknown>];
    expect(tokens).toEqual([tokenA]);
    expect(payload).toEqual({ type: 'pendiente.due', pendienteId, badge: 0 });
  });

  it('a tenant without a current plan gets no push (ADR 0025 §2)', async () => {
    const tenantId = await tenant('no-plan');
    const userId = new Types.ObjectId().toString();
    await device(tenantId, userId);
    const provider = fakeProvider();

    await processPushSendJob({ tenantId, userId, payload: { type: 'message.new', conversationId } }, provider, vi.fn());
    expect(provider.send).not.toHaveBeenCalled();
  });

  it('a user without devices or a missing tenant does not call the provider', async () => {
    const provider = fakeProvider();
    const tenantId = await tenant();
    await processPushSendJob(
      { tenantId, userId: new Types.ObjectId().toString(), payload: { type: 'message.new', conversationId } },
      provider,
      vi.fn(),
    );
    await processPushSendJob(
      {
        tenantId: new Types.ObjectId().toString(),
        userId: new Types.ObjectId().toString(),
        payload: { type: 'message.new', conversationId },
      },
      provider,
      vi.fn(),
    );
    expect(provider.send).not.toHaveBeenCalled();
  });

  it('a provider error propagates so BullMQ retries', async () => {
    const tenantId = await tenant();
    const userId = new Types.ObjectId().toString();
    await device(tenantId, userId);
    const provider = fakeProvider();
    provider.send.mockRejectedValue(new Error('network down'));

    await expect(
      processPushSendJob({ tenantId, userId, payload: { type: 'message.new', conversationId } }, provider, vi.fn()),
    ).rejects.toThrow('network down');
  });
});

describe('processPushReceiptsJob', () => {
  it('deletes the tokens whose receipt says DeviceNotRegistered', async () => {
    const tenantId = await tenant();
    const userId = new Types.ObjectId().toString();
    const keep = await device(tenantId, userId);
    const gone = await device(tenantId, userId);
    const provider = fakeProvider();
    provider.checkReceipts.mockResolvedValue({ invalidTokens: [gone] });

    await processPushReceiptsJob(
      { tenantId, tickets: [{ token: keep, ticketId: 'a' }, { token: gone, ticketId: 'b' }] },
      provider,
    );
    expect(await listUserTokens(tenantId, userId)).toEqual([keep]);
  });
});
