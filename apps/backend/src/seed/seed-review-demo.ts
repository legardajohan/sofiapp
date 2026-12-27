/**
 * MOB-22 — fictional data for the store review account (App Store and Google Play).
 *
 * Fills ONE company with conversations, leads in several stages and notes with pending follow-ups,
 * so whoever reviews the app never lands on empty screens. Guarantees:
 * - It writes only into the tenant given by `--tenant`, and only when `--confirm` repeats that
 *   tenant's exact name.
 * - It refuses a tenant with a WhatsApp channel: that is a real company, and the review company must
 *   never be able to message anyone.
 * - It creates no users and no passwords. The reviewer account is the company's principal
 *   administrator, created apart with a random password.
 * - Phone numbers are fictional (`570000000NNN` is not a valid Colombian number: mobiles start with
 *   3) and there is no media, so nothing points to a broken file.
 * - It is idempotent: every run deletes the previous demo documents (`metaUserId` prefixed with
 *   `demo-`) with their leads, notes and pending history, and never touches anything else.
 *
 * Usage (dev):
 *   pnpm --filter @sofiapp/api seed:review -- --tenant=<id> --confirm="<exact tenant name>"
 *   pnpm --filter @sofiapp/api seed:review -- --tenant=<id> --confirm="<exact tenant name>" --reset
 * On the server, from the compiled build:
 *   node --env-file=<api.env> dist/seed/seed-review-demo.js --tenant=<id> --confirm="<name>"
 */
import { pathToFileURL } from 'node:url';
import mongoose, { Types } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import {
  countScoped,
  createScoped,
  deleteManyScoped,
  findOneScoped,
  findScoped,
} from '../repositories/base.repository.js';
import { MetaIntegration } from '../features/channel/channel.model.js';
import { Cliente } from '../features/cliente/cliente.model.js';
import { ContactNote } from '../features/contact-note/contact-note.model.js';
import { createNota } from '../features/contact-note/contact-note.service.js';
import { listEstados } from '../features/estado/estado.service.js';
import { Lead } from '../features/lead/lead.model.js';
import { createLeadFromConversation, updateLeadEstado } from '../features/lead/lead.service.js';
import { Message } from '../features/message/message.model.js';
import { PendienteEvento } from '../features/organizador/organizador.model.js';
import { diaEnZona } from '../features/pendiente/pendiente.fechas.js';
import { Tenant } from '../features/tenant/tenant.model.js';
import { User } from '../features/users/user.model.js';
import {
  CONVERSACIONES,
  DEMO_PREFIX,
  type SeedConversation,
  construirDocs,
  crearTagsDemo,
  limpiarDemo,
} from './seed-inbox-demo.js';

/** Not a valid Colombian number (mobiles start with 3), so it can never reach a real person. */
export const REVIEW_PHONE_PREFIX = '570000000';

/** The review company's time zone, for the pending follow-ups' dates. */
const REVIEW_TZ = 'America/Bogota';
const DAY_MS = 24 * 60 * 60 * 1000;

/** The dev script, with fictional phones and without media (its URLs point to `demo.invalid`). */
export function reviewConversations(): SeedConversation[] {
  return CONVERSACIONES.map((conversation, index) => {
    const phone = `${REVIEW_PHONE_PREFIX}${String(index + 1).padStart(3, '0')}`;
    return {
      ...conversation,
      telefono: phone,
      metaUserId: `${DEMO_PREFIX}${phone}`,
      mensajes: conversation.mensajes.filter((message) => !message.attachmentUrl),
    };
  });
}

/**
 * Throws unless the tenant exists, `confirmName` is its exact name and it has no WhatsApp channel.
 * The messages are for whoever runs the script, in Spanish like the rest of the seeds.
 */
export async function assertReviewTenant(tenantId: Types.ObjectId, confirmName: string | undefined): Promise<void> {
  const tenant = await Tenant.findById(tenantId, { nombre: 1 }).lean<{ nombre?: string } | null>();
  if (!tenant) throw new Error(`No existe el tenant ${tenantId.toString()}.`);
  if (!confirmName || confirmName !== tenant.nombre) {
    throw new Error('Para sembrar, --confirm debe repetir el nombre exacto de la empresa de revisión.');
  }
  if ((await countScoped(MetaIntegration, tenantId)) > 0) {
    throw new Error('La empresa tiene un canal de WhatsApp: no es una empresa de revisión. No se siembra.');
  }
}

/** Deletes the demo conversations of the tenant with everything the review seed hangs on them. */
export async function cleanReviewDemo(
  tenantId: Types.ObjectId,
): Promise<{ conversations: number; messages: number; leads: number; notes: number }> {
  const demo = await findScoped(Cliente, tenantId, { metaUserId: { $regex: `^${DEMO_PREFIX}` } })
    .select({ _id: 1 })
    .lean<{ _id: Types.ObjectId }[]>();
  const ids = demo.map((conversation) => conversation._id);
  const leads = await deleteManyScoped(Lead, tenantId, { clienteId: { $in: ids } });
  const notes = await deleteManyScoped(ContactNote, tenantId, { clienteId: { $in: ids } });
  await deleteManyScoped(PendienteEvento, tenantId, { clienteId: { $in: ids } });
  const removed = await limpiarDemo(tenantId);
  return {
    conversations: removed.clientes,
    messages: removed.mensajes,
    leads: leads.deletedCount,
    notes: notes.deletedCount,
  };
}

export interface ReviewSeedResult {
  conversations: number;
  messages: number;
  leads: number;
  notes: number;
  pending: number;
}

/** Conversations (by index in the script) that become leads, and the note each one gets. */
const LEAD_PLAN: { conversation: number; note: string; pendingInDays?: number; pendingAt?: string }[] = [
  { conversation: 0, note: 'Confirmar la cita de matrícula con la beca del 20 %.', pendingInDays: 1, pendingAt: '10:00' },
  { conversation: 1, note: 'Enviar los horarios del curso intensivo.', pendingInDays: 2, pendingAt: '15:30' },
  { conversation: 2, note: 'Verificar el comprobante antes de confirmar el cupo.' },
  { conversation: 4, note: 'Bienvenida enviada; agendar la primera clase.', pendingInDays: 3, pendingAt: '09:00' },
];

/**
 * Seeds the demo data of the review company. `actorId` is the company's principal administrator:
 * the reviewer, who gets the conversations of the «Mías» filter, owns the leads and writes the notes.
 */
export async function seedReviewDemo(
  tenantId: Types.ObjectId,
  actorId: Types.ObjectId,
  now: Date = new Date(),
): Promise<ReviewSeedResult> {
  await cleanReviewDemo(tenantId);

  const conversations = reviewConversations();
  const tagIds = await crearTagsDemo(tenantId, conversations);
  const { clientes, mensajes } = construirDocs(tenantId, actorId, now, tagIds, conversations);
  // `timestamps: false` keeps the historical dates built above (same as the dev seed).
  for (const conversation of clientes) {
    await createScoped(Cliente, tenantId, { ...conversation }, { timestamps: false });
  }
  for (const message of mensajes) {
    await createScoped(Message, tenantId, { ...message }, { timestamps: false });
  }

  // Leads spread over the active stages, so the funnel shows more than one column.
  const stages = (await listEstados(tenantId)).filter((stage) => stage.activo && !stage.esSalida);
  const actor = actorId.toString();
  let pending = 0;
  for (const [index, plan] of LEAD_PLAN.entries()) {
    const conversation = clientes[plan.conversation];
    if (!conversation) continue;
    const lead = await createLeadFromConversation(tenantId, actor, {
      clienteId: conversation._id.toString(),
      nombre: conversation.nombre ?? 'Contacto de prueba',
      telefono: conversation.telefono,
    });
    const stage = stages[index % Math.max(stages.length, 1)];
    if (stage && stage.key !== lead.estado) await updateLeadEstado(tenantId, actor, lead.id, stage.key);

    const day =
      plan.pendingInDays === undefined ? undefined : diaEnZona(new Date(now.getTime() + plan.pendingInDays * DAY_MS), REVIEW_TZ);
    await createNota(tenantId, actor, conversation._id.toString(), plan.note, {
      ...(day ? { pendiente: true, programadoDia: day, programadoHora: plan.pendingAt, tz: REVIEW_TZ } : {}),
    });
    if (day) pending += 1;
  }

  return {
    conversations: clientes.length,
    messages: mensajes.length,
    leads: LEAD_PLAN.length,
    notes: LEAD_PLAN.length,
    pending,
  };
}

/** The company's principal administrator: the account the reviewer signs in with. */
async function resolveReviewer(tenantId: Types.ObjectId): Promise<Types.ObjectId> {
  const reviewer = await findOneScoped(User, tenantId, { rolEmpresa: 'administrador', activo: true })
    .sort({ createdAt: 1 })
    .lean<{ _id: Types.ObjectId } | null>();
  if (!reviewer) throw new Error('La empresa de revisión no tiene un administrador activo.');
  return reviewer._id;
}

interface Args {
  tenant?: string;
  confirm?: string;
  reset: boolean;
}

export function parseReviewArgs(argv: string[]): Args {
  const flag = (name: string): string | undefined =>
    argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
  const tenant = flag('tenant');
  const confirm = flag('confirm');
  return {
    ...(tenant !== undefined ? { tenant } : {}),
    ...(confirm !== undefined ? { confirm } : {}),
    reset: argv.includes('--reset'),
  };
}

async function main(): Promise<void> {
  const args = parseReviewArgs(process.argv.slice(2));
  if (!args.tenant || !Types.ObjectId.isValid(args.tenant)) {
    throw new Error('Falta --tenant=<id> de la empresa de revisión.');
  }
  const tenantId = new Types.ObjectId(args.tenant);

  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await assertReviewTenant(tenantId, args.confirm);
    if (args.reset) {
      const removed = await cleanReviewDemo(tenantId);
      logger.info('Datos de revisión eliminados.', { tenantId: tenantId.toString(), ...removed });
      return;
    }
    const result = await seedReviewDemo(tenantId, await resolveReviewer(tenantId));
    logger.info('Empresa de revisión sembrada.', { tenantId: tenantId.toString(), ...result });
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    logger.error('Seed de revisión fallido.', { error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
  });
}
