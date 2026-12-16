import { describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import { Cliente } from '../cliente/cliente.model.js';
import { listConversations } from './conversation.service.js';
import type { ListConversationsQuery } from './conversation.validation.js';

const tenantId = new Types.ObjectId().toString();
const advisorId = new Types.ObjectId().toString();

async function newContact(nombre: string, telefono: string, overrides: Record<string, unknown> = {}) {
  return Cliente.create({
    tenantId: new Types.ObjectId(tenantId),
    metaUserId: `wa-${new Types.ObjectId().toString()}`,
    nombre,
    telefono,
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    customFields: {},
    tags: [],
    ...overrides,
  });
}

function query(overrides: Partial<ListConversationsQuery> = {}): ListConversationsQuery {
  return { page: 1, limit: 20, filtro: 'todos', ...overrides };
}

describe('conversation.service — text search (MOB-14)', () => {
  it('matches the contact name without caring about case', async () => {
    const ana = await newContact('Ana Ruiz', '573001112233');
    await newContact('Pedro Pérez', '573159998877');

    const result = await listConversations(tenantId, advisorId, query({ q: 'ana r' }));
    expect(result.data.map((c) => c.id)).toEqual([ana._id.toString()]);
    expect(result.total).toBe(1);
  });

  it('matches the phone by its digits', async () => {
    await newContact('Ana Ruiz', '573001112233');
    const pedro = await newContact('Pedro Pérez', '573159998877');

    const result = await listConversations(tenantId, advisorId, query({ q: '315 999' }));
    expect(result.data.map((c) => c.id)).toEqual([pedro._id.toString()]);
  });

  it('combines with the inbox filter and escapes metacharacters', async () => {
    const mine = await newContact('Tienda (Centro)', '573204445566', {
      asesorId: new Types.ObjectId(advisorId),
    });
    await newContact('Tienda (Centro)', '573204445567');

    const result = await listConversations(tenantId, advisorId, query({ q: '(Centro)', filtro: 'mios' }));
    expect(result.data.map((c) => c.id)).toEqual([mine._id.toString()]);
    expect((await listConversations(tenantId, advisorId, query({ q: '.*' }))).total).toBe(0);
  });
});
