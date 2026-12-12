import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

// MOB-11: route-level isolation of the two thread actions the mobile app starts using that had
// only service-level tests: Sofi on/off and the media retry. Another tenant's token gets 404 and
// nothing changes (docs/multi-tenancy.md §8).

// Real constants, fake queues: no Redis when importing `app`.
vi.mock('../../config/queues.js', async (original) => {
  const real = await original<typeof import('../../config/queues.js')>();
  return {
    ...real,
    inboundQueue: { add: vi.fn() },
    kbIndexQueue: { add: vi.fn().mockResolvedValue(undefined) },
    aiReplyQueue: { add: vi.fn().mockResolvedValue(undefined) },
    mediaIngestQueue: { add: vi.fn().mockResolvedValue(undefined) },
  };
});
vi.mock('../../realtime/realtime.publisher.js', () => ({
  publishRealtime: vi.fn(),
  subscribeRealtime: vi.fn(),
}));

import app from '../../app.js';
import { mediaIngestQueue } from '../../config/queues.js';
import { publishRealtime } from '../../realtime/realtime.publisher.js';
import { Cliente } from '../cliente/cliente.model.js';
import { Message } from '../message/message.model.js';
import { createScoped } from '../../repositories/base.repository.js';
import { enableTenantForTest, enabledRandomTenantId } from '../billing/billing.test-helpers.js';

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const ACTOR = '507f1f77bcf86cd799439012';
const CSRF = 'test-csrf-token';

const tenantA = new Types.ObjectId();

function tokenFor(tenantId: string): string {
  return jwt.sign(
    { sub: ACTOR, tenantId, email: 'u@e.com', nombre: 'U', rol: 'admin', rolEmpresa: 'asesor', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
}

function withAuth(req: request.Test, token: string): request.Test {
  return req.set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`]).set('X-CSRF-Token', CSRF);
}

let clienteId: string;
let messageId: string;

beforeEach(async () => {
  vi.clearAllMocks();
  await enableTenantForTest(tenantA.toString());
  await Promise.all([Cliente.deleteMany({}), Message.deleteMany({})]);
  const cliente = await createScoped(Cliente, tenantA, {
    metaUserId: `wa-${new Types.ObjectId().toString()}`,
    telefono: '573001112233',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    iaHabilitada: true,
    customFields: {},
    tags: [],
  });
  clienteId = String(cliente._id);
  const message = await createScoped(Message, tenantA, {
    clienteId: cliente._id,
    canal: 'whatsapp',
    direccion: 'inbound',
    sender: 'user',
    tipo: 'imagen',
    media: { estado: 'fallida', mimeType: 'image/jpeg', error: 'El enlace de Meta expiró.', metaMediaId: 'media-1' },
    status: 'sent',
  });
  messageId = String(message._id);
});

describe('PATCH /api/conversations/:id/ia — tenant isolation (MOB-11)', () => {
  it("another tenant's token gets 404 and Sofi stays as it was", async () => {
    const res = await withAuth(
      request(app).patch(`/api/conversations/${clienteId}/ia`).send({ habilitada: false }),
      tokenFor(await enabledRandomTenantId()),
    );

    expect(res.status).toBe(404);
    const doc = await Cliente.collection.findOne({ _id: new Types.ObjectId(clienteId) });
    expect(doc?.['iaHabilitada']).toBe(true);
    expect(publishRealtime).not.toHaveBeenCalled();
  });

  it("the owner tenant's token changes it", async () => {
    const res = await withAuth(
      request(app).patch(`/api/conversations/${clienteId}/ia`).send({ habilitada: false }),
      tokenFor(tenantA.toString()),
    );

    expect(res.status).toBe(200);
    expect(res.body.iaHabilitada).toBe(false);
  });
});

describe('POST /api/media/:id/reintentar — tenant isolation (MOB-11)', () => {
  it("another tenant's token gets 404 and nothing is queued", async () => {
    const res = await withAuth(
      request(app).post(`/api/media/${messageId}/reintentar`),
      tokenFor(await enabledRandomTenantId()),
    );

    expect(res.status).toBe(404);
    expect(mediaIngestQueue.add).not.toHaveBeenCalled();
    const doc = await Message.collection.findOne({ _id: new Types.ObjectId(messageId) });
    expect((doc?.['media'] as Record<string, unknown>)['estado']).toBe('fallida');
  });

  it("the owner tenant's token queues the download again", async () => {
    const res = await withAuth(request(app).post(`/api/media/${messageId}/reintentar`), tokenFor(tenantA.toString()));

    expect(res.status).toBeLessThan(300);
    expect(mediaIngestQueue.add).toHaveBeenCalledTimes(1);
  });
});
