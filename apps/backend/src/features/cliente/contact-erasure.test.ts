import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../config/queues.js', async (original) => ({
  ...(await original<typeof import('../../config/queues.js')>()),
  inboundQueue: { add: vi.fn() },
}));
const { eliminar } = vi.hoisted(() => ({ eliminar: vi.fn() }));
vi.mock('../../integrations/storage/index.js', async (original) => ({
  ...(await original<typeof import('../../integrations/storage/index.js')>()),
  getMediaStorage: () => ({ eliminar }),
}));

import app from '../../app.js';
import { createScoped } from '../../repositories/base.repository.js';
import { AuditEvent } from '../audit/audit.model.js';
import { enableTenantForTest } from '../billing/billing.test-helpers.js';
import { CampaignRecipient } from '../campaign/campaign-recipient.model.js';
import { ContactNote } from '../contact-note/contact-note.model.js';
import { Lead } from '../lead/lead.model.js';
import { Message } from '../message/message.model.js';
import { Notification } from '../notification/notification.model.js';
import { crearNota, crearUsuario } from '../pendiente/pendiente.fixtures.js';
import { Cliente } from './cliente.model.js';

const PHONE = '573001112233';
const EMAIL = 'ana@empresa.test';
const CSRF = 'test-csrf-token';
const tenantA = new Types.ObjectId();
const tenantB = new Types.ObjectId();

function erase(
  tenantId: Types.ObjectId,
  contactId: string,
  options: { rolEmpresa?: string; confirmation?: string } = {},
): request.Test {
  const token = jwt.sign(
    {
      sub: new Types.ObjectId().toString(),
      tenantId: tenantId.toString(),
      email: 'u@e.com',
      nombre: 'U',
      rol: 'admin',
      rolEmpresa: options.rolEmpresa ?? 'administrador',
      activo: true,
    },
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    { expiresIn: '1h' },
  );
  return request(app)
    .post(`/api/clientes/${contactId}/erasure`)
    .set('Cookie', [`token=${token}`, `csrfToken=${CSRF}`])
    .set('X-CSRF-Token', CSRF)
    .send({ confirmation: options.confirmation ?? 'ELIMINAR' });
}

/** The same person as a contact of one company, with data in every place that keeps it. */
async function seed(tenantId: Types.ObjectId): Promise<string> {
  await enableTenantForTest(tenantId.toString());
  const contact = await createScoped(Cliente, tenantId, {
    metaUserId: PHONE,
    telefono: PHONE,
    nombre: 'Ana Pérez',
    canalOrigen: 'whatsapp',
  });
  const clienteId = contact._id as Types.ObjectId;
  const userId = await crearUsuario(tenantId, `Asesor ${tenantId.toString()}`);
  const message = {
    clienteId,
    canal: 'whatsapp',
    direccion: 'inbound',
    sender: 'user',
    tipo: 'imagen',
    texto: 'Soy Ana',
    status: 'sent',
  };
  for (const folder of ['own-message', 'campaigns/c1']) {
    await createScoped(Message, tenantId, {
      ...message,
      media: {
        estado: 'disponible',
        mimeType: 'image/png',
        mediaKey: `${tenantId.toString()}/${folder}/file.png`,
        intentos: 0,
      },
    });
  }
  await crearNota(tenantId, clienteId.toString(), userId, 'Ana pidió beca');
  const lead = await createScoped(Lead, tenantId, {
    nombre: 'Ana Pérez',
    telefono: PHONE,
    correo: EMAIL,
    clienteId,
    responsableId: new Types.ObjectId(userId),
    estado: 'pagado',
    origen: {
      tipo: 'conversacion',
      conversacionId: clienteId,
      convertidoPor: new Types.ObjectId(userId),
      convertidoAt: new Date(),
    },
  });
  for (const estado of ['enviado', 'pendiente']) {
    await createScoped(CampaignRecipient, tenantId, {
      campaignId: new Types.ObjectId(),
      clienteId,
      telefono: PHONE,
      estado,
    });
  }
  await createScoped(Notification, tenantId, {
    userId: new Types.ObjectId(userId),
    tipo: 'handoff',
    conversacionId: clienteId,
    clienteResumen: 'Ana Pérez',
    actorNombre: 'Sofi',
    mensaje: 'Ana Pérez espera',
  });
  for (const [entidad, entidadId, antes] of [
    ['cliente', clienteId, { nombre: 'Ana Pérez' }],
    ['lead', lead._id, { telefono: PHONE }],
    // A lead deleted before: only its audit copy is left.
    ['lead', new Types.ObjectId(), { clienteId: clienteId.toString(), telefono: PHONE }],
  ] as const) {
    await createScoped(AuditEvent, tenantId, {
      accion: 'cliente.update',
      entidad,
      entidadId,
      antes,
      despues: {},
    });
  }
  return clienteId.toString();
}

const MODELS = [Cliente, Message, ContactNote, Lead, CampaignRecipient, Notification, AuditEvent];

async function dump(tenantId: Types.ObjectId): Promise<string> {
  const docs = await Promise.all(
    MODELS.map((model) => model.collection.find({ tenantId }).sort({ _id: 1 }).toArray()),
  );
  return JSON.stringify(docs);
}

describe('contact erasure', () => {
  let contactA: string;

  beforeEach(async () => {
    eliminar.mockReset().mockResolvedValue(undefined);
    await Promise.all(MODELS.map((model) => model.collection.deleteMany({})));
    contactA = await seed(tenantA);
  });

  it('leaves no name, phone, email or link to the person, and reports what it did', async () => {
    const res = await erase(tenantA, contactA);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      deleted: { messages: 2, files: 1, notes: 1 },
      anonymized: { leads: 1, campaignRecipients: 2 },
    });
    const everything = await dump(tenantA);
    for (const personal of ['Ana', PHONE, EMAIL]) expect(everything).not.toContain(personal);

    // Only the evidence of the erasure still names the internal id.
    const receipts = await AuditEvent.find({ tenantId: tenantA, accion: 'cliente.erased' }).lean();
    expect(receipts).toHaveLength(1);
    expect(await Lead.countDocuments({ tenantId: tenantA, estado: 'pagado' })).toBe(1);
    expect(await CampaignRecipient.countDocuments({ tenantId: tenantA, estado: 'pendiente' })).toBe(0);
  });

  it("deletes the contact's own files, never a shared campaign image", async () => {
    await erase(tenantA, contactA);
    expect(eliminar.mock.calls).toEqual([[`${tenantA.toString()}/own-message/file.png`]]);
  });

  it('stops with everything intact if a file cannot be deleted, and can be repeated', async () => {
    eliminar.mockRejectedValueOnce(new Error('storage down'));
    expect((await erase(tenantA, contactA)).status).toBe(500);
    expect(await Message.countDocuments({ tenantId: tenantA })).toBe(2);
    expect((await erase(tenantA, contactA)).status).toBe(200);
  });

  it('isolation: another company cannot erase it, and its own copy of the person is untouched', async () => {
    await seed(tenantB);
    const before = await dump(tenantB);

    expect((await erase(tenantB, contactA)).status).toBe(404);
    expect(await Cliente.countDocuments({ _id: contactA })).toBe(1);

    await erase(tenantA, contactA);
    expect(await dump(tenantB)).toBe(before);
  });

  it.each(['coordinador', 'asesor'])('a %s cannot erase', async (rolEmpresa) => {
    expect((await erase(tenantA, contactA, { rolEmpresa })).status).toBe(403);
    expect(await Cliente.countDocuments({ _id: contactA })).toBe(1);
  });

  it('requires the typed confirmation', async () => {
    expect((await erase(tenantA, contactA, { confirmation: 'eliminar' })).status).toBe(400);
    expect(await Cliente.countDocuments({ _id: contactA })).toBe(1);
  });
});
