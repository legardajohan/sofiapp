import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Types } from 'mongoose';

// Reassigning is clean-up, not a sale (MOB-15 D1): the campaign conversion must never be called.
vi.mock('../campaign/campaign.metrics.service.js', () => ({
  registrarConversionCampana: vi.fn(),
}));

import { createScoped, findScoped } from '../../repositories/base.repository.js';
import { Lead } from '../lead/lead.model.js';
import { AuditEvent } from '../audit/audit.model.js';
import { registrarConversionCampana } from '../campaign/campaign.metrics.service.js';
import { seedEstados } from '../../seed/seed-estados.js';
import { Estado } from './estado.model.js';
import { createEstado, deleteEstado, listEstados, updateEstado } from './estado.service.js';

const tenant = new Types.ObjectId();
const tenantStr = tenant.toString();
const actorId = new Types.ObjectId().toString();

async function leadIn(estado: string, telefono: string, esPrueba = false): Promise<string> {
  const actor = new Types.ObjectId();
  const lead = await createScoped(Lead, tenant, {
    nombre: `Lead ${telefono}`,
    telefono,
    clienteId: new Types.ObjectId(),
    estado,
    responsableId: actor,
    esPrueba,
    origen: {
      tipo: 'conversacion',
      conversacionId: new Types.ObjectId(),
      convertidoPor: actor,
      convertidoAt: new Date(),
    },
  });
  return String(lead._id);
}

async function stageId(key: string): Promise<string> {
  const stage = (await listEstados(tenantStr)).find((e) => e.key === key);
  if (!stage) throw new Error(`Stage ${key} is not seeded`);
  return stage.id;
}

async function estadosOf(): Promise<string[]> {
  const leads = await findScoped(Lead, tenant, {}).lean<{ estado: string }[]>();
  return leads.map((l) => l.estado).sort();
}

describe('MOB-15 D1 — deleting a stage moves its leads to another one', () => {
  beforeEach(async () => {
    await Estado.deleteMany({});
    await Lead.deleteMany({});
    await AuditEvent.deleteMany({});
    await Estado.syncIndexes();
    await Lead.syncIndexes();
    await seedEstados(tenant);
    vi.mocked(registrarConversionCampana).mockClear();
  });

  it('moves every lead, test leads included, and then deletes the stage', async () => {
    const visit = await createEstado(tenantStr, { label: 'Visita agendada' });
    await leadIn('visita-agendada', '573001112233');
    await leadIn('visita-agendada', '573001112234');
    await leadIn('visita-agendada', '573001112235', true);

    await deleteEstado(tenantStr, visit.id, { moveTo: await stageId('pagado'), actorId });

    expect(await estadosOf()).toEqual(['pagado', 'pagado', 'pagado']);
    expect((await listEstados(tenantStr)).map((e) => e.key)).not.toContain('visita-agendada');
  });

  it('writes one `lead.estado` audit event per lead, authored by the actor', async () => {
    const visit = await createEstado(tenantStr, { label: 'Visita agendada' });
    const a = await leadIn('visita-agendada', '573001112233');
    const b = await leadIn('visita-agendada', '573001112234');

    await deleteEstado(tenantStr, visit.id, { moveTo: await stageId('pagado'), actorId });

    const events = await findScoped(AuditEvent, tenant, { accion: 'lead.estado' }).lean<
      { entidadId: Types.ObjectId; actorId: Types.ObjectId; antes: unknown; despues: unknown }[]
    >();
    expect(events.map((e) => String(e.entidadId)).sort()).toEqual([a, b].sort());
    for (const event of events) {
      expect(String(event.actorId)).toBe(actorId);
      expect(event.antes).toEqual({ estado: 'visita-agendada' });
      expect(event.despues).toEqual({ estado: 'pagado' });
    }
  });

  it('does not count a campaign conversion, even into a conversion stage', async () => {
    const visit = await createEstado(tenantStr, { label: 'Visita agendada' });
    await leadIn('visita-agendada', '573001112233');

    await deleteEstado(tenantStr, visit.id, { moveTo: await stageId('pagado'), actorId });

    expect(registrarConversionCampana).not.toHaveBeenCalled();
  });

  it('refuses an archived destination with 400 and moves nothing', async () => {
    const visit = await createEstado(tenantStr, { label: 'Visita agendada' });
    const archived = await createEstado(tenantStr, { label: 'Antigua' });
    await updateEstado(tenantStr, archived.id, { activo: false });
    await leadIn('visita-agendada', '573001112233');

    await expect(
      deleteEstado(tenantStr, visit.id, { moveTo: archived.id, actorId }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await estadosOf()).toEqual(['visita-agendada']);
  });

  it('refuses the same stage as destination with 400', async () => {
    const visit = await createEstado(tenantStr, { label: 'Visita agendada' });
    await leadIn('visita-agendada', '573001112233');

    await expect(
      deleteEstado(tenantStr, visit.id, { moveTo: visit.id, actorId }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect((await listEstados(tenantStr)).map((e) => e.key)).toContain('visita-agendada');
  });

  it('404 for a destination that does not exist, and the stage stays', async () => {
    const visit = await createEstado(tenantStr, { label: 'Visita agendada' });
    await leadIn('visita-agendada', '573001112233');

    await expect(
      deleteEstado(tenantStr, visit.id, { moveTo: new Types.ObjectId().toString(), actorId }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect((await listEstados(tenantStr)).map((e) => e.key)).toContain('visita-agendada');
  });

  it('still refuses with 409 `en_uso` when no destination is given', async () => {
    const visit = await createEstado(tenantStr, { label: 'Visita agendada' });
    await leadIn('visita-agendada', '573001112233');

    await expect(deleteEstado(tenantStr, visit.id)).rejects.toMatchObject({
      statusCode: 409,
      details: { motivo: 'en_uso', enUso: 1 },
    });
  });

  it('the entry stage cannot be deleted even with a destination', async () => {
    await leadIn('nuevo', '573001112233');

    await expect(
      deleteEstado(tenantStr, await stageId('nuevo'), { moveTo: await stageId('pagado'), actorId }),
    ).rejects.toMatchObject({ statusCode: 409, details: { motivo: 'entrada' } });
    expect(await estadosOf()).toEqual(['nuevo']);
  });
});
