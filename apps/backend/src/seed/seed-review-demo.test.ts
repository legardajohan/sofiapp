import { describe, it, expect, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import { countScoped, createScoped, findScoped } from '../repositories/base.repository.js';
import { MetaIntegration } from '../features/channel/channel.model.js';
import { Cliente } from '../features/cliente/cliente.model.js';
import { ContactNote } from '../features/contact-note/contact-note.model.js';
import { Lead } from '../features/lead/lead.model.js';
import { Message } from '../features/message/message.model.js';
import { PendienteEvento } from '../features/organizador/organizador.model.js';
import { Tenant } from '../features/tenant/tenant.model.js';
import { User } from '../features/users/user.model.js';
import { crearContacto, crearUsuario, convertirEnLead } from '../features/pendiente/pendiente.fixtures.js';
import { encrypt } from '../utils/crypto.util.js';
import { seedEstados } from './seed-estados.js';
import {
  REVIEW_PHONE_PREFIX,
  assertReviewTenant,
  cleanReviewDemo,
  parseReviewArgs,
  reviewConversations,
  seedReviewDemo,
} from './seed-review-demo.js';

async function createCompany(name: string): Promise<Types.ObjectId> {
  const doc = await Tenant.create({
    nombre: name,
    slug: `${name.toLowerCase().replace(/\W+/g, '-')}-${new Types.ObjectId().toHexString()}`,
    contacto: { email: 'empresa@example.test', telefono: '1' },
  });
  const tenantId = doc._id as Types.ObjectId;
  await seedEstados(tenantId);
  return tenantId;
}

interface Snapshot {
  conversations: number;
  messages: number;
  leads: number;
  notes: number;
  events: number;
}

async function snapshot(tenantId: Types.ObjectId): Promise<Snapshot> {
  return {
    conversations: await countScoped(Cliente, tenantId),
    messages: await countScoped(Message, tenantId),
    leads: await countScoped(Lead, tenantId),
    notes: await countScoped(ContactNote, tenantId),
    events: await countScoped(PendienteEvento, tenantId),
  };
}

describe('MOB-22 — review company seed', () => {
  let review: Types.ObjectId;
  let reviewer: Types.ObjectId;
  let other: Types.ObjectId;
  let realContact: string;

  beforeEach(async () => {
    review = await createCompany('SofiApp Revisión');
    reviewer = new Types.ObjectId(await crearUsuario(review, 'Revisor'));
    // A real-looking company next to it, with its own data, that the seed must never touch.
    other = await createCompany('Academia Real');
    const otherAdmin = await crearUsuario(other, 'Admin real');
    const otherContact = await crearContacto(other, { nombre: 'Cliente real' });
    await convertirEnLead(other, otherContact, otherAdmin, { nombre: 'Cliente real', estado: 'nuevo' });
    // A contact of the review company that is not demo data either.
    realContact = await crearContacto(review, { nombre: 'Contacto propio' });
  });

  it('fills the review company with conversations, leads in several stages and pending notes', async () => {
    const result = await seedReviewDemo(review, reviewer);

    const conversations = reviewConversations();
    expect(result.conversations).toBe(conversations.length);
    expect(await countScoped(Cliente, review)).toBe(conversations.length + 1);
    const leads = await findScoped(Lead, review, {}).lean();
    expect(leads).toHaveLength(result.leads);
    expect(new Set(leads.map((lead) => lead.estado)).size).toBeGreaterThan(1);
    expect(leads.every((lead) => String(lead.responsableId) === reviewer.toString())).toBe(true);
    expect(await countScoped(ContactNote, review, { pendiente: true })).toBe(result.pending);
    expect(result.pending).toBeGreaterThan(0);
  });

  it('never writes into another company nor touches the review company’s own data (isolation)', async () => {
    const before = await snapshot(other);
    await seedReviewDemo(review, reviewer);
    await cleanReviewDemo(review);
    expect(await snapshot(other)).toEqual(before);
    expect(await countScoped(Cliente, review, { _id: realContact })).toBe(1);
  });

  it('is idempotent and its reset leaves nothing of the demo behind', async () => {
    await seedReviewDemo(review, reviewer);
    const first = await snapshot(review);
    await seedReviewDemo(review, reviewer);
    expect(await snapshot(review)).toEqual(first);

    await cleanReviewDemo(review);
    expect(await snapshot(review)).toEqual({ conversations: 1, messages: 0, leads: 0, notes: 0, events: 0 });
  });

  it('uses fictional phones, no media and creates no users', async () => {
    const usersBefore = await User.countDocuments({});
    await seedReviewDemo(review, reviewer);
    expect(await User.countDocuments({})).toBe(usersBefore);

    for (const conversation of reviewConversations()) {
      expect(conversation.telefono.startsWith(REVIEW_PHONE_PREFIX)).toBe(true);
      expect(conversation.mensajes.every((message) => !message.attachmentUrl)).toBe(true);
    }
    const seeded = await findScoped(Cliente, review, { metaUserId: /^demo-/ }).lean();
    expect(seeded.every((conversation) => conversation.telefono.startsWith(REVIEW_PHONE_PREFIX))).toBe(true);
  });

  it('only accepts the exact company name and refuses a company with a WhatsApp channel', async () => {
    await expect(assertReviewTenant(review, undefined)).rejects.toThrow(/nombre exacto/);
    await expect(assertReviewTenant(review, 'SofiApp revision')).rejects.toThrow(/nombre exacto/);
    await expect(assertReviewTenant(review, 'SofiApp Revisión')).resolves.toBeUndefined();
    await expect(assertReviewTenant(new Types.ObjectId(), 'x')).rejects.toThrow(/No existe/);

    await createScoped(MetaIntegration, other, {
      canal: 'whatsapp',
      wabaId: `waba-${other.toString()}`,
      phoneNumberId: `phone-${other.toString()}`,
      accessTokenEnc: encrypt('token'),
      activo: true,
    });
    await expect(assertReviewTenant(other, 'Academia Real')).rejects.toThrow(/canal de WhatsApp/);
  });

  it('reads its flags from the command line', () => {
    expect(parseReviewArgs(['--tenant=abc', '--confirm=SofiApp QA (interna)', '--reset'])).toEqual({
      tenant: 'abc',
      confirm: 'SofiApp QA (interna)',
      reset: true,
    });
    expect(parseReviewArgs([])).toEqual({ reset: false });
  });
});
