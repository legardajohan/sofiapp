import { Types } from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { createScoped, findByIdScoped } from '../../repositories/base.repository.js';
import { AuditEvent } from '../audit/audit.model.js';
import { Cliente } from './cliente.model.js';
import { isOptOutRequest, registerOptOut } from './marketing-opt-out.js';

describe('isOptOutRequest', () => {
  it.each([
    'SALIR',
    ' salir. ',
    '«Salir»',
    'Salir, por favor',
    'STOP',
    'Darme de baja',
    'No quiero recibir más mensajes',
    'Hola, no me envíen más publicidad, gracias',
    'Detener promociones',
  ])('takes %j as a clear request', (text) => {
    expect(isOptOutRequest(text)).toBe(true);
  });

  it.each([
    '¿A qué hora puedo salir?',
    'Quiero salir de dudas',
    'baja',
    'Prefiero la gama baja',
    'cancelar',
    'no',
    'No quiero ese curso',
    '¿Cómo me doy de baja del curso?',
    '',
    undefined,
  ])('does not take %j as a request', (text) => {
    expect(isOptOutRequest(text)).toBe(false);
  });
});

describe('registerOptOut', () => {
  const tenantA = new Types.ObjectId();
  const tenantB = new Types.ObjectId();

  async function createContact(tenantId: Types.ObjectId): Promise<string> {
    const doc = await createScoped(Cliente, tenantId, {
      metaUserId: '573001112233',
      telefono: '573001112233',
      canalOrigen: 'whatsapp',
    });
    return String(doc._id);
  }

  beforeEach(async () => {
    await Promise.all([Cliente.deleteMany({}), AuditEvent.deleteMany({})]);
  });

  it('sets it once and leaves one audit event by the system', async () => {
    const id = await createContact(tenantA);

    expect(await registerOptOut(tenantA, id)).toBe(true);
    expect(await registerOptOut(tenantA, id)).toBe(false);

    expect((await findByIdScoped(Cliente, tenantA, id).lean())?.marketingOptOut).toBe(true);
    const events = await AuditEvent.find({ tenantId: tenantA }).lean();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorId: null, despues: { marketingOptOut: true } });
  });

  it('isolation: the same person stays subscribed in another company', async () => {
    const idA = await createContact(tenantA);
    const idB = await createContact(tenantB);

    await registerOptOut(tenantA, idA);
    expect(await registerOptOut(tenantA, idB)).toBe(false);

    expect((await findByIdScoped(Cliente, tenantB, idB).lean())?.marketingOptOut).not.toBe(true);
  });
});
