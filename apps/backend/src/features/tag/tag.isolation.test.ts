import { describe, it, expect, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import { createScoped, findByIdScoped } from '../../repositories/base.repository.js';
import { Cliente } from '../cliente/cliente.model.js';
import { Tag } from './tag.model.js';
import {
  assertTagsDelTenant,
  createTag,
  deleteTag,
  findTagById,
  findTagsByIds,
  listTags,
  updateTag,
} from './tag.service.js';
import type { IClienteDocument } from '../cliente/cliente.types.js';

/** A contact of `tenantId` carrying the given tag ids. */
async function contactWithTags(
  tenantId: Types.ObjectId,
  metaUserId: string,
  tagIds: string[],
): Promise<string> {
  const contact = await createScoped(Cliente, tenantId, {
    metaUserId,
    telefono: '573001112233',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    customFields: {},
    tagIds: tagIds.map((id) => new Types.ObjectId(id)),
  });
  return String(contact._id);
}

async function tagIdsOf(tenantId: Types.ObjectId, contactId: string): Promise<string[]> {
  const doc = await findByIdScoped(Cliente, tenantId, contactId).lean<IClienteDocument>();
  return (doc?.tagIds ?? []).map(String);
}

/**
 * Multi-tenant isolation of the tag catalog (MOB-15 D5). Every write receives a tag `id` from the
 * client — the only part of the request that does not come from the token — so each path is
 * checked from the other company's side.
 */
describe('MOB-15 — multi-tenant isolation of tags', () => {
  const tenantA = new Types.ObjectId();
  const tenantB = new Types.ObjectId();

  beforeEach(async () => {
    await Tag.deleteMany({});
    await Cliente.deleteMany({});
    await Tag.syncIndexes();
  });

  it('B does not list any tag of A', async () => {
    const ofA = await createTag(tenantA, { nombre: 'Urgente', color: '#DC2626' });
    await createTag(tenantB, { nombre: 'Interesado', color: '#16A34A' });

    const listB = await listTags(tenantB);

    expect(listB.map((t) => t.nombre)).toEqual(['Interesado']);
    expect(listB.some((t) => t.id === ofA.id)).toBe(false);
  });

  it('a tag of A does not exist for B', async () => {
    const ofA = await createTag(tenantA, { nombre: 'Urgente', color: '#DC2626' });

    expect(await findTagById(tenantB, ofA.id)).toBeNull();
    expect((await findTagsByIds(tenantB, [ofA.id])).size).toBe(0);
    await expect(assertTagsDelTenant(tenantB, [ofA.id])).rejects.toMatchObject({ statusCode: 422 });
  });

  it('B cannot rename or recolor a tag of A', async () => {
    const ofA = await createTag(tenantA, { nombre: 'Urgente', color: '#DC2626' });

    await expect(
      updateTag(tenantB, ofA.id, { nombre: 'Secuestrada', color: '#2563EB' }),
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(await findTagById(tenantA, ofA.id)).toMatchObject({ nombre: 'Urgente', color: '#DC2626' });
  });

  it('B cannot delete a tag of A, and the contacts of A keep it', async () => {
    const ofA = await createTag(tenantA, { nombre: 'Urgente', color: '#DC2626' });
    const contactA = await contactWithTags(tenantA, 'wa_a', [ofA.id]);

    await expect(deleteTag(tenantB, ofA.id)).rejects.toMatchObject({ statusCode: 404 });

    expect(await findTagById(tenantA, ofA.id)).not.toBeNull();
    expect(await tagIdsOf(tenantA, contactA)).toEqual([ofA.id]);
  });

  it('deleting a tag in B only removes it from the contacts of B', async () => {
    const ofB = await createTag(tenantB, { nombre: 'Temporal', color: '#EA580C' });
    const contactB = await contactWithTags(tenantB, 'wa_b', [ofB.id]);
    // A contact of A that (wrongly) carries the same id: the `$pull` must not reach across.
    const contactA = await contactWithTags(tenantA, 'wa_a', [ofB.id]);

    await deleteTag(tenantB, ofB.id);

    expect(await tagIdsOf(tenantB, contactB)).toEqual([]);
    expect(await tagIdsOf(tenantA, contactA)).toEqual([ofB.id]);
  });
});
