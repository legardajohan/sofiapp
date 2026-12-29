import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { probe, inspectToken } = vi.hoisted(() => ({ probe: vi.fn(), inspectToken: vi.fn() }));
vi.mock('../../integrations/meta/meta-connection.client.js', async (original) => ({
  ...(await original<typeof import('../../integrations/meta/meta-connection.client.js')>()),
  metaConnectionClient: { probe, inspectToken },
}));
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn() }));

import { createScoped, findOneScoped } from '../../repositories/base.repository.js';
import { encrypt } from '../../utils/crypto.util.js';
import { Notification } from '../notification/notification.model.js';
import { crearUsuario } from '../pendiente/pendiente.fixtures.js';
import { User } from '../users/user.model.js';
import {
  applyAccountUpdate,
  checkConnection,
  listConnectedTenantIds,
  refreshTokenExpiry,
} from './channel-connection.service.js';
import { MetaIntegration } from './channel.model.js';
import { connectChannel, getChannelStatus } from './channel.service.js';
import type { IMetaIntegration } from './channel.types.js';

const tenantA = new Types.ObjectId();
const tenantB = new Types.ObjectId();
const DAY_MS = 86_400_000;

async function connect(tenantId: Types.ObjectId, phoneNumberId: string): Promise<void> {
  await createScoped(MetaIntegration, tenantId, {
    canal: 'whatsapp',
    wabaId: 'shared-waba',
    phoneNumberId,
    accessTokenEnc: encrypt(`token-${phoneNumberId}`),
    activo: true,
  });
}

function read(tenantId: Types.ObjectId): Promise<IMetaIntegration | null> {
  return findOneScoped(MetaIntegration, tenantId, {}).lean<IMetaIntegration>().exec();
}

function notices(tenantId: Types.ObjectId): Promise<Array<{ mensaje: string }>> {
  return Notification.find({ tenantId, tipo: 'channel_connection' })
    .sort({ createdAt: 1 })
    .lean<Array<{ mensaje: string }>>()
    .exec();
}

function inDays(days: number): { expiresAt: Date } {
  return { expiresAt: new Date(Date.now() + days * DAY_MS - 60_000) };
}

beforeEach(async () => {
  probe.mockReset().mockResolvedValue('ok');
  inspectToken.mockReset().mockResolvedValue(null);
  await Promise.all([
    MetaIntegration.deleteMany({}),
    Notification.deleteMany({}),
    User.deleteMany({}),
  ]);
  for (const [tenantId, name] of [
    [tenantA, 'Admin A'],
    [tenantB, 'Admin B'],
  ] as const) {
    const userId = await crearUsuario(tenantId, name);
    await User.updateOne({ _id: userId }, { $set: { rolEmpresa: 'administrador' } });
  }
  await connect(tenantA, 'phone-a');
  await connect(tenantB, 'phone-b');
});

describe('checkConnection', () => {
  it('marks a rejected credential and warns once, only in that company', async () => {
    probe.mockResolvedValue('token_invalid');

    await checkConnection(tenantA);
    await checkConnection(tenantA);

    expect((await read(tenantA))?.connectionIssue?.reason).toBe('token_invalid');
    expect(await notices(tenantA)).toHaveLength(1);
    // Same WABA, other company: untouched.
    expect((await read(tenantB))?.connectionIssue).toBeNull();
    expect(await notices(tenantB)).toHaveLength(0);
  });

  it('an unclear answer from Meta changes nothing', async () => {
    probe.mockResolvedValue('unknown');
    await checkConnection(tenantA);
    expect((await read(tenantA))?.connectionIssue).toBeNull();
    expect(await notices(tenantA)).toHaveLength(0);
  });

  it('clears the issue when the credential works again', async () => {
    probe.mockResolvedValueOnce('access_lost');
    await checkConnection(tenantA);
    await checkConnection(tenantA);
    expect((await read(tenantA))?.connectionIssue).toBeNull();
  });

  it('reconnecting during the check does not mark the new credential', async () => {
    probe.mockImplementationOnce(async () => {
      await connectChannel(tenantA, {
        wabaId: 'shared-waba',
        phoneNumberId: 'phone-a',
        accessToken: 'new-token',
      });
      return 'token_invalid';
    });
    await checkConnection(tenantA);
    expect((await read(tenantA))?.connectionIssue).toBeNull();
  });
});

describe('token expiry', () => {
  it('an unknown date is reported as unknown', async () => {
    inspectToken.mockResolvedValue({ expiresAt: null });
    await refreshTokenExpiry(tenantA);

    const status = await getChannelStatus(tenantA);
    expect(status.tokenExpiresAt).toBeNull();
    expect(status.tokenCheckedAt).not.toBeNull();
    expect(await notices(tenantA)).toHaveLength(0);
  });

  it('warns once per threshold: 15, 7, 3 and 1 days', async () => {
    for (const days of [40, 14, 12, 7, 6, 3, 1, 1]) {
      inspectToken.mockResolvedValue(inDays(days));
      await refreshTokenExpiry(tenantA);
    }
    expect((await notices(tenantA)).map((n) => n.mensaje.match(/vence (.*?)\./)?.[1])).toEqual([
      'en 14 días',
      'en 7 días',
      'en 3 días',
      'en menos de un día',
    ]);
    expect(await notices(tenantB)).toHaveLength(0);
  });

  it('a reconnection starts clean and stores the new date without exposing the token', async () => {
    inspectToken.mockResolvedValue(inDays(1));
    await refreshTokenExpiry(tenantA);
    probe.mockResolvedValue('token_invalid');
    await checkConnection(tenantA);

    const next = inDays(60);
    inspectToken.mockResolvedValue(next);
    const status = await connectChannel(tenantA, {
      wabaId: 'shared-waba',
      phoneNumberId: 'phone-a',
      accessToken: 'new-secret',
    });

    expect(status.connectionIssue).toBeNull();
    expect(status.tokenExpiresAt).toBe(next.expiresAt.toISOString());
    expect(JSON.stringify(status)).not.toContain('new-secret');
    expect((await read(tenantA))?.expiryNoticeDays).toBeNull();
  });
});

describe('applyAccountUpdate', () => {
  it.each([
    ['PARTNER_REMOVED', 'access_lost'],
    ['PARTNER_APP_UNINSTALLED', 'access_lost'],
    ['ACCOUNT_DELETED', 'account_deleted'],
    ['ACCOUNT_OFFBOARDED', 'account_offboarded'],
  ])('%s is verified with Meta and marked as %s', async (event, reason) => {
    probe.mockResolvedValue('access_lost');
    await applyAccountUpdate(tenantA, event);
    expect((await read(tenantA))?.connectionIssue?.reason).toBe(reason);
  });

  it('a late or foreign removal does not break a connection that still works', async () => {
    await applyAccountUpdate(tenantA, 'PARTNER_REMOVED');
    expect((await read(tenantA))?.connectionIssue).toBeNull();
    expect(await notices(tenantA)).toHaveLength(0);
  });

  it('a restriction warns without marking the connection as broken', async () => {
    await applyAccountUpdate(tenantA, 'ACCOUNT_RESTRICTION');
    expect(await notices(tenantA)).toHaveLength(1);
    expect((await read(tenantA))?.connectionIssue).toBeNull();
  });

  it('events without consequences do nothing', async () => {
    await applyAccountUpdate(tenantA, 'PARTNER_ADDED');
    expect(probe).not.toHaveBeenCalled();
    expect(await notices(tenantA)).toHaveLength(0);
  });
});

it('the daily sweep only lists companies with an active channel', async () => {
  await MetaIntegration.updateOne({ tenantId: tenantB }, { $set: { activo: false } });
  expect(await listConnectedTenantIds()).toEqual([tenantA.toString()]);
});
