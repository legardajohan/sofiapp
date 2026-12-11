/**
 * Idempotent sends over HTTP (MOB-07, ADR 0027 D11): a retry with the same `Idempotency-Key` sends
 * one WhatsApp, and the key is scoped by tenant and user, both from the token.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

vi.mock('../../config/queues.js', () => ({
  KB_INDEX_QUEUE_NAME: 'kb-index',
  KB_INDEX_JOB_NAME: 'index-document',
  INBOUND_QUEUE_NAME: 'inbound-messages',
  AI_REPLY_QUEUE_NAME: 'ai-reply',
  AI_REPLY_JOB_NAME: 'auto-reply',
  MEDIA_INGEST_QUEUE_NAME: 'media-ingest',
  MEDIA_INGEST_JOB: 'descargar',
  inboundQueue: { add: vi.fn() },
  kbIndexQueue: { add: vi.fn().mockResolvedValue(undefined) },
  aiReplyQueue: { add: vi.fn().mockResolvedValue(undefined) },
  mediaIngestQueue: { add: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('../../realtime/realtime.publisher.js', () => ({
  publishRealtime: vi.fn(),
  subscribeRealtime: vi.fn(),
}));

const { mockSendText } = vi.hoisted(() => ({ mockSendText: vi.fn() }));

vi.mock('../../integrations/meta/meta-whatsapp.client.js', () => ({
  metaWhatsAppClient: { sendText: mockSendText, sendTemplate: vi.fn(), sendMedia: vi.fn() },
}));

vi.mock('../channel/channel.service.js', () => ({
  getIntegrationWithToken: vi.fn(async () => ({ phoneNumberId: '123', accessToken: 'tok' })),
}));

vi.mock('../usage/usage.service.js', () => ({
  assertWithinQuota: vi.fn(),
  incrementUsage: vi.fn(),
}));

import app from '../../app.js';
import { Cliente } from '../cliente/cliente.model.js';
import { Message } from '../message/message.model.js';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import {
  createMemoryIdempotencyStore,
  setIdempotencyStoreForTests,
} from '../../services/idempotency/idempotency.service.js';

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CSRF = 'test-csrf-token';
const USER_A = '507f1f77bcf86cd799439012';
const USER_B = '507f1f77bcf86cd799439013';
const tenantA = new Types.ObjectId();
const tenantB = new Types.ObjectId();
const KEY = '7d1d2f0a-6a51-4c1b-8d7e-0f1e2d3c4b5a';

function token(tenantId: Types.ObjectId, sub: string): string {
  return jwt.sign(
    { sub, tenantId: tenantId.toString(), email: 'u@e.com', nombre: 'U', rol: 'admin', rolEmpresa: 'admin', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
}

async function conversation(tenantId: Types.ObjectId, metaUserId: string): Promise<string> {
  const cliente = await Cliente.create({
    tenantId,
    metaUserId,
    telefono: '573001112233',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    ventana24hExpiraEn: new Date(Date.now() + 60 * 60 * 1000),
    customFields: {},
    tags: [],
  });
  return (cliente._id as Types.ObjectId).toString();
}

function send(tenantId: Types.ObjectId, user: string, conversationId: string, key?: string) {
  const req = request(app)
    .post(`/api/conversations/${conversationId}/messages`)
    .set('Cookie', [`token=${token(tenantId, user)}`, `csrfToken=${CSRF}`])
    .set('X-CSRF-Token', CSRF);
  if (key) req.set('Idempotency-Key', key);
  return req.send({ texto: 'Hola' });
}

let conversationA: string;
let conversationB: string;

beforeEach(async () => {
  vi.clearAllMocks();
  setIdempotencyStoreForTests(createMemoryIdempotencyStore());
  await Promise.all([enableTenantForTest(tenantA.toString()), enableTenantForTest(tenantB.toString())]);
  await Promise.all([Cliente.deleteMany({}), Message.deleteMany({})]);
  let n = 0;
  mockSendText.mockImplementation(async () => ({ messageId: `wamid.${++n}` }));
  conversationA = await conversation(tenantA, 'wa_idem_a');
  conversationB = await conversation(tenantB, 'wa_idem_b');
});

describe('POST /api/conversations/:id/messages with Idempotency-Key', () => {
  it('sends one WhatsApp for a retried key and answers with the same message', async () => {
    const first = await send(tenantA, USER_A, conversationA, KEY);
    const retry = await send(tenantA, USER_A, conversationA, KEY);

    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body.id).toBe(first.body.id);
    expect(mockSendText).toHaveBeenCalledTimes(1);
    expect(await Message.countDocuments({ tenantId: tenantA, direccion: 'outbound' })).toBe(1);
  });

  it('does not share a key between users of the same tenant', async () => {
    const a = await send(tenantA, USER_A, conversationA, KEY);
    const b = await send(tenantA, USER_B, conversationA, KEY);
    expect(b.body.id).not.toBe(a.body.id);
    expect(mockSendText).toHaveBeenCalledTimes(2);
  });

  it('does not share a key between tenants', async () => {
    const a = await send(tenantA, USER_A, conversationA, KEY);
    const b = await send(tenantB, USER_A, conversationB, KEY);
    expect(b.status).toBe(201);
    expect(b.body.id).not.toBe(a.body.id);
    expect(mockSendText).toHaveBeenCalledTimes(2);
    expect(await Message.countDocuments({ tenantId: tenantB, direccion: 'outbound' })).toBe(1);
  });

  it('keeps sending without a key, and rejects a key that is not a UUID', async () => {
    await send(tenantA, USER_A, conversationA);
    await send(tenantA, USER_A, conversationA);
    expect(mockSendText).toHaveBeenCalledTimes(2);
    const bad = await send(tenantA, USER_A, conversationA, 'retry-1');
    expect(bad.status).toBe(400);
  });
});
