import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../realtime/realtime.publisher.js', () => ({
  publishRealtime: vi.fn(),
  subscribeRealtime: vi.fn(),
}));
import { Types } from 'mongoose';
import { createScoped } from '../../repositories/base.repository.js';
import { Cliente } from '../cliente/cliente.model.js';
import { User } from '../users/user.model.js';
import { Semaforo } from '../semaforo/semaforo.model.js';
import { seedSemaforos } from '../../seed/seed-semaforos.js';
import { leadListQuerySchema } from '@sofiapp/shared/leads';
import { Lead } from './lead.model.js';
import { createLeadFromConversation, listLeads, updateLeadSemaforo } from './lead.service.js';

const tenant = new Types.ObjectId();

async function newContact(metaUserId: string, telefono: string): Promise<string> {
  const doc = await createScoped(Cliente, tenant, {
    metaUserId,
    telefono,
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    customFields: {},
    tagIds: [],
    ultimoMensajeAt: new Date(),
  });
  return String(doc._id);
}

describe('MOB-14 — lead search (q)', () => {
  let advisor: string;
  const ids = { ana: '', pedro: '', special: '' };

  async function newLead(key: keyof typeof ids, nombre: string, telefono: string): Promise<void> {
    const clienteId = await newContact(`wa_${key}`, telefono);
    ids[key] = (await createLeadFromConversation(tenant.toString(), advisor, { nombre, telefono, clienteId })).id;
  }

  beforeEach(async () => {
    await Lead.deleteMany({});
    await Cliente.deleteMany({});
    await User.deleteMany({});
    await Semaforo.deleteMany({});
    await Lead.syncIndexes();
    await seedSemaforos(tenant);

    advisor = String(
      (
        await createScoped(User, tenant, {
          nombre: 'Asesor',
          email: 'search@empresa.test',
          passwordHash: 'x',
          rol: 'admin',
          rolEmpresa: 'administrador',
          activo: true,
        })
      )._id,
    );

    await newLead('ana', 'Ana María Ruiz', '573001112233');
    await newLead('pedro', 'Pedro Pérez', '573159998877');
    await newLead('special', 'Tienda (Centro) 2.0', '573204445566');
  });

  const search = (q: string, extra: Record<string, string> = {}): ReturnType<typeof listLeads> =>
    listLeads(tenant.toString(), { page: 1, limit: 20, q, ...extra });

  it('matches the name without caring about case', async () => {
    const result = await search('ANA MAR');
    expect(result.data.map((l) => l.id)).toEqual([ids.ana]);
  });

  it('matches the phone by its digits, whatever the format typed', async () => {
    const result = await search('+57 315-999');
    expect(result.data.map((l) => l.id)).toEqual([ids.pedro]);
  });

  it('treats regex metacharacters literally', async () => {
    expect((await search('(Centro) 2.0')).data.map((l) => l.id)).toEqual([ids.special]);
    // `.*` would match everything if it were a regex.
    expect((await search('.*')).total).toBe(0);
  });

  it('combines with the other filters', async () => {
    await updateLeadSemaforo(tenant.toString(), advisor, ids.ana, 'verde');
    expect((await search('a', { semaforo: 'verde' })).data.map((l) => l.id)).toEqual([ids.ana]);
    expect((await search('pedro', { semaforo: 'verde' })).total).toBe(0);
  });

  it('few digits only search the name', async () => {
    // "57" is in every phone: it must not turn the search into "everything".
    expect((await search('57')).total).toBe(0);
  });

  it('rejects an empty or too long text at the edge', () => {
    expect(leadListQuerySchema.safeParse({ q: '   ' }).success).toBe(false);
    expect(leadListQuerySchema.safeParse({ q: 'x'.repeat(81) }).success).toBe(false);
    expect(leadListQuerySchema.safeParse({ q: 'ana' }).success).toBe(true);
  });
});
