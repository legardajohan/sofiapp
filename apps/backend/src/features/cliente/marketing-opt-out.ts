import { Types } from 'mongoose';
import { findOneAndUpdateScoped } from '../../repositories/base.repository.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { Cliente } from './cliente.model.js';

type TenantId = string | Types.ObjectId;

/**
 * Whole messages that mean "stop sending me campaigns", already normalised. The comparison is against
 * the entire message, never a substring: «¿a qué hora puedo salir?» is a question, not an opt-out.
 *
 * Words with another everyday meaning when sent alone («baja», «cancelar», «no») are left out on
 * purpose: a person can still set the opt-out from the contact card.
 */
const OPT_OUT_MESSAGES: ReadonlySet<string> = new Set([
  'salir',
  'stop',
  'unsubscribe',
  'stop promotions',
  'detener promociones',
  'dar de baja',
  'darme de baja',
  'quiero darme de baja',
  'cancelar suscripcion',
  'no mas mensajes',
  'no mas publicidad',
  'no quiero mas mensajes',
  'no quiero mas publicidad',
  'no quiero recibir mas mensajes',
  'no quiero recibir mas publicidad',
  'no quiero recibir mas promociones',
  'no quiero recibir mas campanas',
  'no me envien mas mensajes',
  'no me envien mas publicidad',
]);

/** Courtesy around a clear request («Salir, por favor») does not make it ambiguous. */
const COURTESY = /^(?:hola|buenos dias|buenas tardes|buenas noches|por favor)\s+|\s+(?:por favor|gracias)$/g;

export const OPT_OUT_CONFIRMATION =
  'Listo, no volverás a recibir campañas nuestras por WhatsApp. Si necesitas algo, puedes escribirnos por aquí cuando quieras.';

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function isOptOutRequest(text: string | undefined): boolean {
  if (!text) return false;
  const normalized = normalize(text);
  return OPT_OUT_MESSAGES.has(normalized) || OPT_OUT_MESSAGES.has(normalized.replace(COURTESY, ''));
}

/**
 * Sets the opt-out of one contact of one company. The same person can still receive campaigns from
 * another company of the platform. Returns `false` when it was already set.
 */
export async function registerOptOut(tenantId: TenantId, clienteId: string): Promise<boolean> {
  const updated = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId), marketingOptOut: { $ne: true } },
    { $set: { marketingOptOut: true } },
  ).lean();
  if (!updated) return false;

  await recordAuditEvent(tenantId, {
    actorId: null,
    accion: 'cliente.update',
    entidad: 'cliente',
    entidadId: clienteId,
    antes: { marketingOptOut: false },
    despues: { marketingOptOut: true, source: 'inbound_message' },
  });
  return true;
}
