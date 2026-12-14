import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Types } from 'mongoose';

const { publishRealtime, enqueuePush } = vi.hoisted(() => ({
  publishRealtime: vi.fn(),
  enqueuePush: vi.fn(),
}));
vi.mock('../realtime/realtime.publisher.js', () => ({
  publishRealtime,
  subscribeRealtime: vi.fn(),
}));
// MOB-13: the push leaves through the queue; here only what would be enqueued is checked.
vi.mock('../services/push/push.enqueue.js', () => ({ enqueuePush }));

const { ContactNote } = await import('../features/contact-note/contact-note.model.js');
const { PendienteEvento } = await import('../features/organizador/organizador.model.js');
const { posponer, cerrarConMotivo, listActivos, setPreferencia } = await import(
  '../features/organizador/organizador.service.js'
);
const { processOrganizadorSweep } = await import('./organizador-sweep.processor.js');
const { crearContacto, crearNota, crearTenant, crearUsuario } = await import(
  '../features/pendiente/pendiente.fixtures.js'
);
const { crearRecordatorio, EN_UNA_HORA, HACE_UNA_HORA } = await import(
  '../features/organizador/organizador.fixtures.js'
);

describe('HU-PDF-02 — barrido del Organizador', () => {
  let tenant: Types.ObjectId;
  let ana: string;
  let contacto: string;

  beforeEach(async () => {
    publishRealtime.mockClear();
    enqueuePush.mockClear();
    tenant = await crearTenant('Academia');
    ana = await crearUsuario(tenant, 'Ana');
    contacto = await crearContacto(tenant, { nombre: 'Luis' });
  });

  it('avisa una sola vez por instante, solo al autor, y deja un evento `vencido`', async () => {
    const id = await crearRecordatorio(tenant, contacto, ana, 'Llamar', {
      recordatorioAt: HACE_UNA_HORA(),
    });
    await crearRecordatorio(tenant, contacto, ana, 'Futuro', { recordatorioAt: EN_UNA_HORA() });

    expect((await processOrganizadorSweep()).avisados).toBe(1);
    expect((await processOrganizadorSweep()).avisados).toBe(0);

    expect(publishRealtime).toHaveBeenCalledTimes(1);
    expect(publishRealtime).toHaveBeenCalledWith({
      type: 'pendiente:vencido',
      tenantId: String(tenant),
      targetUserId: ana,
      notaId: id,
    });
    expect(await PendienteEvento.countDocuments({ tipo: 'vencido' })).toBe(1);
  });

  it('CA-14 — dos barridos concurrentes producen un único `vencido`', async () => {
    await crearRecordatorio(tenant, contacto, ana, 'Llamar', { recordatorioAt: HACE_UNA_HORA() });
    const [a, b] = await Promise.all([processOrganizadorSweep(), processOrganizadorSweep()]);
    expect(a.avisados + b.avisados).toBe(1);
    expect(await PendienteEvento.countDocuments({ tipo: 'vencido' })).toBe(1);
    expect(publishRealtime).toHaveBeenCalledTimes(1);
  });

  it('CA-07 — un cerrado no se vuelve a avisar', async () => {
    const at = HACE_UNA_HORA();
    const id = await crearRecordatorio(tenant, contacto, ana, 'Llamar', { recordatorioAt: at });
    await cerrarConMotivo(tenant, ana, id, {
      motivoKeys: ['venta'],
      motivoIds: [],
      tagIds: [],
      version: at.toISOString(),
    });
    publishRealtime.mockClear();
    expect((await processOrganizadorSweep()).avisados).toBe(0);
    expect(publishRealtime).not.toHaveBeenCalled();
  });

  it('CA-09 — tras posponer, la nueva hora vuelve a avisar', async () => {
    const at = HACE_UNA_HORA();
    const id = await crearRecordatorio(tenant, contacto, ana, 'Llamar', { recordatorioAt: at });
    await processOrganizadorSweep();

    const manana = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const pospuesto = await posponer(tenant, ana, id, {
      motivo: 'No contestó',
      nuevoDia: manana,
      nuevaHora: '09:00',
      tz: 'America/Bogota',
      tagIds: [],
      version: at.toISOString(),
    });
    expect((await processOrganizadorSweep()).avisados).toBe(0);

    const llegada = new Date(new Date(pospuesto.recordatorioAt!).getTime() + 1000);
    expect((await processOrganizadorSweep(llegada)).avisados).toBe(1);
    expect(await PendienteEvento.countDocuments({ tipo: 'vencido' })).toBe(2);
  });

  it('HU-PDF-02 A1 — con «10 minutos antes» avisa antes de la hora y sin que esté vencido', async () => {
    const en5min = new Date(Date.now() + 5 * 60_000);
    await crearRecordatorio(tenant, contacto, ana, 'Llamar', { recordatorioAt: en5min, avisoAntesMin: 10 });
    await crearRecordatorio(tenant, contacto, ana, 'Sin anticipación', { recordatorioAt: en5min });

    expect((await processOrganizadorSweep()).avisados).toBe(1);
    const activos = await listActivos(tenant, ana);
    expect(activos.items.map((i) => i.descripcion)).toEqual(['Llamar']);
    // Aún no llegó la hora del pendiente: avisa, pero no está vencido.
    expect(activos.items[0]?.estado).toBe('pendiente');
    expect(activos.items[0]?.avisoAntesMin).toBe(10);
  });

  it('CA-16 — rellena el instante de un pendiente legado con la zona de la empresa', async () => {
    const id = await crearNota(tenant, contacto, ana, 'Legado', {
      programadoDia: '2026-12-01',
      programadoHora: '10:00',
    });
    const doc = await ContactNote.findById(id).lean();
    expect(doc?.recordatorioAt ?? null).toBeNull();

    expect((await processOrganizadorSweep()).rellenados).toBe(1);
    const relleno = await ContactNote.findById(new Types.ObjectId(id)).lean();
    // Zona por defecto del tenant: America/Bogota.
    expect(relleno?.recordatorioAt?.toISOString()).toBe('2026-12-01T15:00:00.000Z');
  });

  describe('MOB-13 — push `pendiente.due`', () => {
    it('a due reminder enqueues one push to the author, with only the id and a deterministic instant', async () => {
      const at = HACE_UNA_HORA();
      const id = await crearRecordatorio(tenant, contacto, ana, 'Llamar a Luis', { recordatorioAt: at });

      await processOrganizadorSweep();
      await processOrganizadorSweep();

      expect(enqueuePush).toHaveBeenCalledTimes(1);
      expect(enqueuePush).toHaveBeenCalledWith(
        String(tenant),
        ana,
        { type: 'pendiente.due', pendienteId: id },
        { dueAt: at },
      );
      expect(JSON.stringify(enqueuePush.mock.calls[0])).not.toContain('Llamar');
      expect(JSON.stringify(enqueuePush.mock.calls[0])).not.toContain('Luis');
    });

    it('after postponing, the push comes at the new time with a new instant, not at the old one', async () => {
      const at = HACE_UNA_HORA();
      const id = await crearRecordatorio(tenant, contacto, ana, 'Llamar', { recordatorioAt: at });
      const manana = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const pospuesto = await posponer(tenant, ana, id, {
        motivo: 'No contestó',
        nuevoDia: manana,
        nuevaHora: '09:00',
        tz: 'America/Bogota',
        tagIds: [],
        version: at.toISOString(),
      });

      await processOrganizadorSweep();
      expect(enqueuePush).not.toHaveBeenCalled();

      const nueva = new Date(pospuesto.recordatorioAt!);
      await processOrganizadorSweep(new Date(nueva.getTime() + 1000));
      expect(enqueuePush).toHaveBeenCalledTimes(1);
      expect(enqueuePush.mock.calls[0]?.[3]).toEqual({ dueAt: nueva });
    });

    it('closed or deleted before falling due: no push', async () => {
      const at = HACE_UNA_HORA();
      const cerrado = await crearRecordatorio(tenant, contacto, ana, 'Cerrado', { recordatorioAt: at });
      await cerrarConMotivo(tenant, ana, cerrado, {
        motivoKeys: ['venta'],
        motivoIds: [],
        tagIds: [],
        version: at.toISOString(),
      });
      const borrado = await crearRecordatorio(tenant, contacto, ana, 'Borrado', { recordatorioAt: at });
      await ContactNote.deleteOne({ _id: new Types.ObjectId(borrado) });

      await processOrganizadorSweep();
      expect(enqueuePush).not.toHaveBeenCalled();
    });

    it('a reopened pending task whose time has not come yet does not push', async () => {
      await crearNota(tenant, contacto, ana, 'Reabierto', {
        programadoDia: '2099-01-01',
        programadoHora: '09:00',
        estado: 'abierto',
      });
      await processOrganizadorSweep();
      expect(enqueuePush).not.toHaveBeenCalled();
    });

    it('with the Organizer turned off, the socket still fires but no push leaves', async () => {
      await setPreferencia(tenant, ana, false);
      await crearRecordatorio(tenant, contacto, ana, 'Llamar', { recordatorioAt: HACE_UNA_HORA() });

      expect((await processOrganizadorSweep()).avisados).toBe(1);
      expect(publishRealtime).toHaveBeenCalledTimes(1);
      expect(enqueuePush).not.toHaveBeenCalled();
    });

    it('two tenants: each push leaves with the tenant of its own note', async () => {
      const otro = await crearTenant('Otra');
      const beto = await crearUsuario(otro, 'Beto');
      const contactoOtro = await crearContacto(otro, { nombre: 'Marta' });
      // Same user id turned off in the other tenant must not silence Ana.
      await setPreferencia(otro, ana, false);
      const idA = await crearRecordatorio(tenant, contacto, ana, 'A', { recordatorioAt: HACE_UNA_HORA() });
      const idB = await crearRecordatorio(otro, contactoOtro, beto, 'B', { recordatorioAt: HACE_UNA_HORA() });

      await processOrganizadorSweep();

      const enviados = enqueuePush.mock.calls.map((c) => [c[0], c[1], (c[2] as { pendienteId: string }).pendienteId]);
      expect(enviados).toEqual(
        expect.arrayContaining([
          [String(tenant), ana, idA],
          [String(otro), beto, idB],
        ]),
      );
      expect(enviados).toHaveLength(2);
    });
  });
});
