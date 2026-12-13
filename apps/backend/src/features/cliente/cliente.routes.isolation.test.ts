import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

// MOB-12: route-level isolation of everything the mobile contact card uses. These routes had only
// service-level tests. Another tenant's token gets 404 and nothing changes (docs/multi-tenancy.md §8).

const { mockExtract, mockSummarize } = vi.hoisted(() => ({ mockExtract: vi.fn(), mockSummarize: vi.fn() }));

vi.mock('../../services/ai/ai-service.singleton.js', () => ({
  getAIService: () => ({ extract: mockExtract, summarize: mockSummarize }),
}));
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
import { Cliente } from './cliente.model.js';
import { Message } from '../message/message.model.js';
import { ContactNote } from '../contact-note/contact-note.model.js';
import { createScoped } from '../../repositories/base.repository.js';
import { enableTenantForTest, enabledRandomTenantId } from '../billing/billing.test-helpers.js';
import { crearContacto, crearNota, crearUsuario } from '../pendiente/pendiente.fixtures.js';

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CSRF = 'test-csrf-token';

const tenantA = new Types.ObjectId();
let actorA: string;
let clienteId: string;
let notaId: string;

function tokenFor(tenantId: string, sub: string = new Types.ObjectId().toString()): string {
  return jwt.sign(
    { sub, tenantId, email: 'u@e.com', nombre: 'U', rol: 'admin', rolEmpresa: 'asesor', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
}

function withAuth(req: request.Test, token: string): request.Test {
  return req.set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`]).set('X-CSRF-Token', CSRF);
}

async function otherTenantToken(): Promise<string> {
  return tokenFor(await enabledRandomTenantId());
}

async function clienteDoc(): Promise<Record<string, unknown> | null> {
  return Cliente.collection.findOne({ _id: new Types.ObjectId(clienteId) });
}

beforeEach(async () => {
  vi.clearAllMocks();
  mockExtract.mockResolvedValue({
    data: { nombreCompleto: 'Ana Pérez', correo: 'ana@empresa.com', telefono: null, interes: 'Inglés' },
  });
  mockSummarize.mockResolvedValue({ data: 'Quiere el curso de inglés.' });
  await enableTenantForTest(tenantA.toString());
  await Promise.all([Cliente.deleteMany({}), Message.deleteMany({}), ContactNote.deleteMany({})]);
  actorA = await crearUsuario(tenantA, 'Asesora A');
  clienteId = await crearContacto(tenantA, { nombre: 'Ana' });
  await createScoped(Message, tenantA, {
    clienteId: new Types.ObjectId(clienteId),
    canal: 'whatsapp',
    direccion: 'inbound',
    sender: 'user',
    tipo: 'texto',
    texto: 'Hola, soy Ana Pérez, quiero el curso de inglés',
    status: 'sent',
  });
  notaId = await crearNota(tenantA, clienteId, actorA, 'Llamar el lunes');
});

describe('contact card routes — tenant isolation (MOB-12)', () => {
  it("another tenant's token cannot read the card", async () => {
    const res = await withAuth(request(app).get(`/api/clientes/${clienteId}/history`), await otherTenantToken());
    expect(res.status).toBe(404);
  });

  it("another tenant's token cannot edit the card", async () => {
    const res = await withAuth(
      request(app).patch(`/api/clientes/${clienteId}`).send({ nombre: 'Intruso' }),
      await otherTenantToken(),
    );
    expect(res.status).toBe(404);
    expect((await clienteDoc())?.['nombre']).toBe('Ana');
  });

  it("another tenant's token cannot run or confirm the AI extraction", async () => {
    const token = await otherTenantToken();
    const extract = await withAuth(request(app).post(`/api/clientes/${clienteId}/extract`), token);
    const confirm = await withAuth(
      request(app).post(`/api/clientes/${clienteId}/extract/confirm`).send({ campos: ['nombreCompleto'] }),
      token,
    );
    expect(extract.status).toBe(404);
    expect(confirm.status).toBe(404);
    expect(mockExtract).not.toHaveBeenCalled();
    const doc = await clienteDoc();
    expect(doc?.['nombre']).toBe('Ana');
    expect(doc?.['datosExtraidos']).toBeUndefined();
  });

  it("another tenant's token cannot generate the summary", async () => {
    const res = await withAuth(request(app).post(`/api/conversations/${clienteId}/summary`), await otherTenantToken());
    expect(res.status).toBe(404);
    expect(mockSummarize).not.toHaveBeenCalled();
  });

  it("another tenant's token cannot list, create, edit or delete notes", async () => {
    const token = await otherTenantToken();
    const base = `/api/clientes/${clienteId}/notas`;
    const list = await withAuth(request(app).get(base), token);
    const create = await withAuth(request(app).post(base).send({ texto: 'Intrusa', pendiente: false }), token);
    const update = await withAuth(request(app).patch(`${base}/${notaId}`).send({ texto: 'Cambiada' }), token);
    const remove = await withAuth(request(app).delete(`${base}/${notaId}`), token);

    expect([list.status, create.status, update.status, remove.status]).toEqual([404, 404, 404, 404]);
    const notes = await ContactNote.collection.find({}).toArray();
    expect(notes).toHaveLength(1);
    expect(String(notes[0]?.['_id'])).toBe(notaId);
  });

  it("the owner tenant's token uses every route", async () => {
    const token = tokenFor(tenantA.toString(), actorA);
    const base = `/api/clientes/${clienteId}`;

    expect((await withAuth(request(app).get(`${base}/history?limit=1`), token)).status).toBe(200);
    const patch = await withAuth(request(app).patch(base).send({ nombre: 'Ana María' }), token);
    expect(patch.status).toBe(200);
    expect(patch.body.nombre).toBe('Ana María');
    expect((await withAuth(request(app).post(`${base}/extract`), token)).status).toBe(200);
    const confirm = await withAuth(request(app).post(`${base}/extract/confirm`).send({ campos: ['interes'] }), token);
    expect(confirm.status).toBe(200);
    expect((await withAuth(request(app).post(`/api/conversations/${clienteId}/summary`), token)).status).toBeLessThan(300);
    expect((await withAuth(request(app).get(`${base}/notas`), token)).status).toBe(200);
    const created = await withAuth(
      request(app).post(`${base}/notas`).send({ texto: 'Enviar precios', pendiente: true, tz: 'America/Bogota' }),
      token,
    );
    expect(created.status).toBe(201);
    expect((await withAuth(request(app).patch(`${base}/notas/${notaId}`).send({ texto: 'Llamar el martes' }), token)).status).toBe(200);
    expect((await withAuth(request(app).delete(`${base}/notas/${notaId}`), token)).status).toBeLessThan(300);
  });
});
