import { randomBytes } from 'node:crypto';
import mongoose, { Types } from 'mongoose';
import { getMediaStorage } from '../../integrations/storage/index.js';
import {
  deleteManyScoped,
  findByIdScoped,
  findOneAndUpdateScoped,
  findScoped,
  updateManyScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { AuditEvent } from '../audit/audit.model.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { CampaignRecipient } from '../campaign/campaign-recipient.model.js';
import { ContactNote } from '../contact-note/contact-note.model.js';
import { FlowState } from '../flow/flow.model.js';
import { Lead } from '../lead/lead.model.js';
import { Message } from '../message/message.model.js';
import { MessageReport } from '../message-report/message-report.model.js';
import { Notification } from '../notification/notification.model.js';
import { PendienteEvento } from '../organizador/organizador.model.js';
import { Cliente } from './cliente.model.js';
import type { IContactErasureReport } from './contact-erasure.types.js';

type TenantId = string | Types.ObjectId;

const ERASED_NAME = 'Contacto eliminado';

interface IIdOnly {
  _id: Types.ObjectId;
}

/** Images of campaigns, templates and headers belong to the company and are shared by many threads. */
const SHARED_FOLDERS: ReadonlySet<string> = new Set(['campaigns', 'templates', 'uploads']);

function isContactFile(tenantId: TenantId, key: string): boolean {
  const [owner, folder] = key.split('/');
  return owner === tenantId.toString() && folder !== undefined && !SHARED_FOLDERS.has(folder);
}

/**
 * Files go first: their keys only exist in the messages. If a deletion fails the operation stops with
 * the messages intact, and repeating it finishes the job.
 */
async function deleteContactFiles(tenantId: TenantId, clienteId: Types.ObjectId): Promise<number> {
  const messages = await findScoped(Message, tenantId, {
    clienteId,
    'media.mediaKey': { $exists: true, $ne: null },
  })
    .select('media.mediaKey')
    .lean<Array<{ media?: { mediaKey?: string } }>>();

  const keys = new Set(
    messages
      .map((m) => m.media?.mediaKey)
      .filter((key): key is string => !!key && isContactFile(tenantId, key)),
  );
  const storage = getMediaStorage();
  for (const key of keys) await storage.eliminar(key);
  return keys.size;
}

/**
 * Erases the personal data of one contact of one company, for a deletion request that the company has
 * already verified. It cannot be undone.
 *
 * Deleted: the contact, its messages and files, notes, reminders, flow state, reports and
 * notifications. Kept without identifying anyone: leads and campaign recipients (totals and reports
 * still add up) and the audit trail (who did what and when, without values). What this function does
 * not reach —database backups and job payloads in Redis— is documented in
 * `docs/legal/eliminacion-datos-contacto.md`.
 */
export async function eraseContact(
  tenantId: TenantId,
  actorId: string,
  clienteId: string,
): Promise<IContactErasureReport> {
  const contact = await findByIdScoped(Cliente, tenantId, clienteId)
    .select('telefono esPrueba')
    .lean<(IIdOnly & { telefono: string; esPrueba?: boolean }) | null>();
  if (!contact) throw new AppError('Contacto no encontrado.', 404);
  if (contact.esPrueba) {
    throw new AppError('La conversación de prueba se borra con «Reiniciar».', 409);
  }

  const id = contact._id;
  const [leads, notes] = await Promise.all([
    findScoped(Lead, tenantId, { clienteId: id }).select('_id').lean<IIdOnly[]>(),
    findScoped(ContactNote, tenantId, { clienteId: id }).select('_id').lean<IIdOnly[]>(),
  ]);
  const files = await deleteContactFiles(tenantId, id);

  const report: IContactErasureReport = {
    erasedAt: new Date().toISOString(),
    deleted: { messages: 0, files, notes: 0 },
    anonymized: { leads: leads.length, campaignRecipients: 0, auditEvents: 0 },
  };

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const options = { session };
      const messages = await deleteManyScoped(Message, tenantId, { clienteId: id }, options);
      const deletedNotes = await deleteManyScoped(ContactNote, tenantId, { clienteId: id }, options);
      await deleteManyScoped(PendienteEvento, tenantId, { clienteId: id }, options);
      await deleteManyScoped(FlowState, tenantId, { clienteId: id }, options);
      await deleteManyScoped(MessageReport, tenantId, { clienteId: id }, options);
      await deleteManyScoped(Notification, tenantId, { conversacionId: id }, options);

      // `clienteId` is required, and unique per campaign in the recipients: each row gets its own
      // random id, so nothing links two of them or leads back to the person.
      for (const lead of leads) {
        const orphanId = new Types.ObjectId(randomBytes(12));
        await findOneAndUpdateScoped(
          Lead,
          tenantId,
          { _id: lead._id },
          {
            $set: {
              nombre: ERASED_NAME,
              telefono: `eliminado-${orphanId.toString()}`,
              clienteId: orphanId,
              'origen.conversacionId': orphanId,
            },
            $unset: { correo: 1 },
          },
          options,
        );
      }

      // Before the anonymisation: whoever was still waiting for a campaign must not receive it.
      await updateManyScoped(
        CampaignRecipient,
        tenantId,
        { clienteId: id, estado: 'pendiente' },
        { $set: { estado: 'omitido', error: ERASED_NAME } },
        options,
      );
      const recipients = await findScoped(CampaignRecipient, tenantId, { clienteId: id })
        .select('_id')
        .session(session)
        .lean<IIdOnly[]>();
      for (const recipient of recipients) {
        await findOneAndUpdateScoped(
          CampaignRecipient,
          tenantId,
          { _id: recipient._id },
          {
            $set: {
              clienteId: new Types.ObjectId(randomBytes(12)),
              telefono: 'eliminado',
              metaMessageId: null,
            },
          },
          options,
        );
      }

      // A lead deleted earlier left a full copy in the audit trail: it is found by its contact.
      const audit = await updateManyScoped(
        AuditEvent,
        tenantId,
        {
          $or: [
            { entidadId: { $in: [id, ...leads.map((l) => l._id), ...notes.map((n) => n._id)] } },
            { entidad: 'lead', 'antes.clienteId': id.toString() },
          ],
        },
        { $set: { antes: {}, despues: {} } },
        options,
      );
      await deleteManyScoped(Cliente, tenantId, { _id: id }, options);

      report.deleted.messages = messages.deletedCount;
      report.deleted.notes = deletedNotes.deletedCount;
      report.anonymized.campaignRecipients = recipients.length;
      report.anonymized.auditEvents = audit.modifiedCount;
    });
  } finally {
    await session.endSession();
  }

  // The evidence that it was done: who, when and how much. No personal data.
  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'cliente.erased',
    entidad: 'cliente',
    entidadId: clienteId,
    antes: {},
    despues: { deleted: report.deleted, anonymized: report.anonymized },
  });
  return report;
}
