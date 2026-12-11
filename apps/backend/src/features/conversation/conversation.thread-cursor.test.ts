import { vi, describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import { Cliente } from '../cliente/cliente.model.js';
import { Message } from '../message/message.model.js';
import { threadSchema } from './conversation.validation.js';

// MOB-06 D2: `before` cursor on the thread. The realtime bridge must not open Redis in tests.
vi.mock('../../realtime/realtime.publisher.js', () => ({
  publishRealtime: vi.fn(),
  subscribeRealtime: vi.fn(),
}));

const { getThread } = await import('./conversation.service.js');

async function newConversation(tenantId: string): Promise<string> {
  const cliente = await Cliente.create({
    tenantId: new Types.ObjectId(tenantId),
    metaUserId: `wa-${new Types.ObjectId().toString()}`,
    telefono: '3000000000',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    customFields: {},
    tags: [],
  });
  return cliente._id.toString();
}

/**
 * Inserts `count` text messages with the given `createdAt` (default: one second apart, oldest first).
 * Raw insert so the `timestamps` option does not overwrite `createdAt` (ties are part of the test).
 */
async function seedMessages(
  tenantId: string,
  clienteId: string,
  count: number,
  createdAt: (i: number) => Date = (i) => new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
): Promise<string[]> {
  const docs = Array.from({ length: count }, (_, i) => ({
    _id: new Types.ObjectId(),
    tenantId: new Types.ObjectId(tenantId),
    clienteId: new Types.ObjectId(clienteId),
    canal: 'whatsapp',
    direccion: 'inbound',
    sender: 'user',
    tipo: 'texto',
    texto: `m${i}`,
    status: 'sent',
    createdAt: createdAt(i),
  }));
  await Message.collection.insertMany(docs);
  return docs.map((d) => d._id.toString());
}

/** Walks the whole thread backwards with the cursor and returns the texts, oldest first. */
async function walkBackwards(tenantId: string, clienteId: string, limit: number): Promise<string[]> {
  const seen: string[] = [];
  let page = await getThread(tenantId, clienteId, { page: 1, limit });
  seen.unshift(...page.data.map((m) => m.texto ?? ''));
  while (page.data.length === limit) {
    const oldest = page.data[0];
    if (!oldest) break;
    page = await getThread(tenantId, clienteId, { page: 1, limit, before: oldest.id });
    seen.unshift(...page.data.map((m) => m.texto ?? ''));
  }
  return seen;
}

describe('thread cursor — multi-tenant isolation (MOB-06 criterion 9)', () => {
  it('a message id of another tenant as cursor → 404, nothing leaks', async () => {
    const tenantA = new Types.ObjectId().toString();
    const tenantB = new Types.ObjectId().toString();
    const conversationA = await newConversation(tenantA);
    const conversationB = await newConversation(tenantB);
    const [foreign] = await seedMessages(tenantA, conversationA, 3);
    await seedMessages(tenantB, conversationB, 3);

    await expect(
      getThread(tenantB, conversationB, { page: 1, limit: 50, before: foreign }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('a message id of another conversation of the same tenant → 404', async () => {
    const tenant = new Types.ObjectId().toString();
    const one = await newConversation(tenant);
    const other = await newConversation(tenant);
    const [fromOther] = await seedMessages(tenant, other, 2);
    await seedMessages(tenant, one, 2);

    await expect(getThread(tenant, one, { page: 1, limit: 50, before: fromOther })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('thread cursor — paging', () => {
  it('without before: newest page, oldest to newest, as before', async () => {
    const tenant = new Types.ObjectId().toString();
    const conversation = await newConversation(tenant);
    await seedMessages(tenant, conversation, 5);

    const res = await getThread(tenant, conversation, { page: 1, limit: 3 });
    expect(res.data.map((m) => m.texto)).toEqual(['m2', 'm3', 'm4']);
    expect(res).toMatchObject({ page: 1, limit: 3, total: 5 });
  });

  it('with before: exactly the `limit` messages before the anchor, without the anchor', async () => {
    const tenant = new Types.ObjectId().toString();
    const conversation = await newConversation(tenant);
    const ids = await seedMessages(tenant, conversation, 6);

    const res = await getThread(tenant, conversation, { page: 1, limit: 2, before: ids[4] });
    expect(res.data.map((m) => m.texto)).toEqual(['m2', 'm3']);
    expect(res.page).toBe(1);
  });

  it('walks every message once even when createdAt ties', async () => {
    const tenant = new Types.ObjectId().toString();
    const conversation = await newConversation(tenant);
    const sameInstant = new Date(Date.UTC(2026, 0, 1));
    await seedMessages(tenant, conversation, 7, () => sameInstant);

    const walked = await walkBackwards(tenant, conversation, 3);
    expect(walked).toHaveLength(7);
    expect(new Set(walked).size).toBe(7);
  });

  it('a message arriving mid-walk does not shift the older pages', async () => {
    const tenant = new Types.ObjectId().toString();
    const conversation = await newConversation(tenant);
    await seedMessages(tenant, conversation, 6);

    const first = await getThread(tenant, conversation, { page: 1, limit: 3 });
    // A new message arrives while the user scrolls up.
    await seedMessages(tenant, conversation, 1, () => new Date(Date.UTC(2026, 0, 2)));
    const older = await getThread(tenant, conversation, { page: 1, limit: 3, before: first.data[0]?.id });

    expect([...older.data, ...first.data].map((m) => m.texto)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4', 'm5']);
  });

  it('rejects a cursor that is not an ObjectId (400 at the edge)', () => {
    const parsed = threadSchema.safeParse({
      body: {},
      params: { id: new Types.ObjectId().toString() },
      query: { before: 'nope' },
    });
    expect(parsed.success).toBe(false);
  });
});
