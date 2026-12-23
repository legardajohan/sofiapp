import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

// Importing `app` must not open Redis.
vi.mock('../../config/queues.js', () => ({
  KB_INDEX_QUEUE_NAME: 'kb-index',
  KB_INDEX_JOB_NAME: 'index-document',
  INBOUND_QUEUE_NAME: 'inbound-messages',
  AI_REPLY_QUEUE_NAME: 'ai-reply',
  AI_REPLY_JOB_NAME: 'auto-reply',
  inboundQueue: { add: vi.fn() },
  kbIndexQueue: { add: vi.fn().mockResolvedValue(undefined) },
  aiReplyQueue: { add: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../../realtime/realtime.publisher.js', () => ({
  publishRealtime: vi.fn(),
  subscribeRealtime: vi.fn(),
}));

import app from '../../app.js';
import { Cliente } from '../cliente/cliente.model.js';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { countAssignedUnread } from './conversation.service.js';

// MOB-08 (criteria 6 and 11): badge of the mobile app icon.

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function bearer(tenantId: string, userId: string): string {
  const token = jwt.sign(
    { sub: userId, tenantId, email: 'u@e.com', nombre: 'U', rol: 'admin', rolEmpresa: 'asesor', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
  return `Bearer ${token}`;
}

let phone = 573000000000;

async function conversation(
  tenantId: string,
  fields: { asesorId?: Types.ObjectId | null; noLeidos?: number; esPrueba?: boolean; metaUserId?: string },
): Promise<void> {
  phone += 1;
  await Cliente.create({
    tenantId: new Types.ObjectId(tenantId),
    canalOrigen: 'whatsapp',
    telefono: String(phone),
    metaUserId: fields.metaUserId ?? `wa-${phone}`,
    asesorId: fields.asesorId ?? null,
    noLeidos: fields.noLeidos ?? 0,
    esPrueba: fields.esPrueba ?? false,
  });
}

describe('countAssignedUnread', () => {
  it('counts only conversations assigned to the user with unread messages', async () => {
    const tenantId = new Types.ObjectId().toString();
    const me = new Types.ObjectId();
    const other = new Types.ObjectId();
    await conversation(tenantId, { asesorId: me, noLeidos: 3 });
    await conversation(tenantId, { asesorId: me, noLeidos: 1 });
    await conversation(tenantId, { asesorId: me, noLeidos: 0 });
    await conversation(tenantId, { asesorId: other, noLeidos: 4 });
    await conversation(tenantId, { asesorId: null, noLeidos: 2 });

    expect(await countAssignedUnread(tenantId, me.toString())).toBe(2);
  });

  it('leaves out sandbox and demo conversations, as the inbox does', async () => {
    const tenantId = new Types.ObjectId().toString();
    const me = new Types.ObjectId();
    await conversation(tenantId, { asesorId: me, noLeidos: 1, esPrueba: true });
    await conversation(tenantId, { asesorId: me, noLeidos: 1, metaUserId: 'demo-1' });

    expect(await countAssignedUnread(tenantId, me.toString())).toBe(0);
  });

  it('isolation: conversations of another tenant assigned to the same user id never count', async () => {
    const tenantA = new Types.ObjectId().toString();
    const tenantB = new Types.ObjectId().toString();
    const me = new Types.ObjectId();
    await conversation(tenantA, { asesorId: me, noLeidos: 1 });
    await conversation(tenantB, { asesorId: me, noLeidos: 7 });
    await conversation(tenantB, { asesorId: me, noLeidos: 2 });

    expect(await countAssignedUnread(tenantA, me.toString())).toBe(1);
    expect(await countAssignedUnread(tenantB, me.toString())).toBe(2);
  });
});

describe('GET /api/conversations/unread-count', () => {
  it('answers the count of the token user inside the token tenant', async () => {
    const tenantId = new Types.ObjectId().toString();
    const foreign = new Types.ObjectId().toString();
    await enableTenantForTest(tenantId);
    const me = new Types.ObjectId();
    await conversation(tenantId, { asesorId: me, noLeidos: 2 });
    await conversation(foreign, { asesorId: me, noLeidos: 9 });

    const res = await request(app)
      .get('/api/conversations/unread-count')
      .set('Authorization', bearer(tenantId, me.toString()));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ assignedUnread: 1 });
  });

  it('a tenant that is not enabled gets 402 SUBSCRIPTION_REQUIRED', async () => {
    const tenantId = new Types.ObjectId().toString();
    const res = await request(app)
      .get('/api/conversations/unread-count')
      .set('Authorization', bearer(tenantId, new Types.ObjectId().toString()));

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ code: 'SUBSCRIPTION_REQUIRED' });
  });

  it('without a token is rejected', async () => {
    const res = await request(app).get('/api/conversations/unread-count');
    expect([401, 403]).toContain(res.status);
  });
});
