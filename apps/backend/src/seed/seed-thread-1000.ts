/**
 * Development seed for MOB-06 criterion 6: one conversation with a long thread (1,000 messages by
 * default) to measure scrolling on a mid-range Android device.
 *
 * DEVELOPMENT ONLY. Refuses to run with `NODE_ENV=production`.
 *
 * Usage:
 *   pnpm --filter @sofiapp/api seed:thread-1000 -- --email=admin@yourcompany.com
 *   pnpm --filter @sofiapp/api seed:thread-1000 -- --tenant=<id> --count=2000
 *   pnpm --filter @sofiapp/api seed:thread-1000 -- --email=... --reset   (deletes it and exits)
 *
 * The conversation uses the `perf-` prefix, not `demo-`: demo conversations are hidden from the inbox
 * (`filtroClientesReales`), and this one has to show up in it. Run `--reset` when done measuring.
 *
 * Mix of message types, so FlashList recycles across them: mostly text (short and long), links, and
 * media in `pendiente`/`fallida` (those need no stored file). Media `disponible` needs real files in
 * storage, so it is measured with a real conversation.
 *
 * Multi-tenancy: this script runs outside HTTP, so the tenant comes from the CLI, is validated
 * against the collection, and every query carries it explicitly, as the scoped repository would.
 */
import mongoose, { Types } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { Cliente } from '../features/cliente/cliente.model.js';
import { Message } from '../features/message/message.model.js';
import { Tenant } from '../features/tenant/tenant.model.js';
import { User } from '../features/users/user.model.js';

const PERF_META_USER_ID = 'perf-thread-1000';
const DEFAULT_COUNT = 1000;
const SECOND = 1000;

interface Args {
  tenant?: string;
  email?: string;
  count: number;
  reset: boolean;
}

function parseArgs(argv: string[]): Args {
  const flag = (name: string): string | undefined =>
    argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
  const count = Number(flag('count') ?? DEFAULT_COUNT);
  return {
    ...(flag('tenant') !== undefined ? { tenant: flag('tenant') } : {}),
    ...(flag('email') !== undefined ? { email: flag('email') } : {}),
    count: Number.isInteger(count) && count > 0 ? count : DEFAULT_COUNT,
    reset: argv.includes('--reset'),
  };
}

async function resolveTenantId(args: Args): Promise<Types.ObjectId> {
  if (args.tenant) {
    if (!Types.ObjectId.isValid(args.tenant)) throw new Error(`--tenant is not an ObjectId: ${args.tenant}`);
    const id = new Types.ObjectId(args.tenant);
    if (!(await Tenant.exists({ _id: id }))) throw new Error(`Tenant ${args.tenant} does not exist.`);
    return id;
  }
  if (args.email) {
    const user = await User.findOne({ email: args.email }).lean();
    if (!user?.tenantId) throw new Error(`${args.email} is not a company user.`);
    return user.tenantId as Types.ObjectId;
  }
  throw new Error('Pass --tenant=<id> or --email=<company user>.');
}

const LONG_TEXT =
  'Hola, quería confirmar los horarios del curso y si el pago se puede hacer en dos cuotas. ' +
  'También me interesa saber si incluye material impreso o todo es virtual, y cuándo empieza el próximo grupo.';

/** The message at position `i` (0 = oldest), alternating types and directions. */
function buildMessage(tenantId: Types.ObjectId, clienteId: Types.ObjectId, i: number, start: number): Record<string, unknown> {
  const inbound = i % 3 !== 2;
  const base = {
    _id: new Types.ObjectId(),
    tenantId,
    clienteId,
    canal: 'whatsapp',
    direccion: inbound ? 'inbound' : 'outbound',
    sender: inbound ? 'user' : i % 2 === 0 ? 'bot' : 'agent',
    status: inbound ? 'delivered' : 'read',
    createdAt: new Date(start + i * 30 * SECOND),
  };
  if (i % 50 === 7) {
    return { ...base, tipo: 'imagen', media: { estado: 'fallida', mimeType: 'image/jpeg', error: 'No se pudo descargar el archivo.' } };
  }
  if (i % 50 === 23) {
    return { ...base, tipo: 'documento', media: { estado: 'pendiente', mimeType: 'application/pdf', nombreArchivo: `cotizacion-${i}.pdf` } };
  }
  if (i % 50 === 41) {
    return { ...base, tipo: 'audio', media: { estado: 'pendiente', mimeType: 'audio/ogg', esNotaDeVoz: true } };
  }
  if (i % 10 === 4) {
    return {
      ...base,
      tipo: 'enlace',
      texto: `Mira esto: https://www.ejemplo.com/curso/${i}`,
      previewEnlace: { url: `https://www.ejemplo.com/curso/${i}`, dominio: 'ejemplo.com' },
    };
  }
  return { ...base, tipo: 'texto', texto: i % 4 === 0 ? `${LONG_TEXT} (#${i})` : `Mensaje ${i}` };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (env.NODE_ENV === 'production') throw new Error('This seed is for development only.');

  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    const tenantId = await resolveTenantId(args);
    const previous = await Cliente.findOne({ tenantId, metaUserId: PERF_META_USER_ID }).select('_id').lean();
    if (previous) {
      await Message.deleteMany({ tenantId, clienteId: previous._id });
      await Cliente.deleteOne({ tenantId, _id: previous._id });
    }
    if (args.reset) {
      logger.info('Perf thread removed.', { tenantId: tenantId.toString() });
      return;
    }

    const clienteId = new Types.ObjectId();
    const start = Date.now() - args.count * 30 * SECOND;
    const messages = Array.from({ length: args.count }, (_, i) => buildMessage(tenantId, clienteId, i, start));
    const last = messages[messages.length - 1];

    await Cliente.collection.insertOne({
      _id: clienteId,
      tenantId,
      metaUserId: PERF_META_USER_ID,
      telefono: '3009990000',
      nombre: `Prueba ${args.count} mensajes`,
      canalOrigen: 'whatsapp',
      estadoComercial: 'nuevo',
      iaHabilitada: false,
      noLeidos: 0,
      ultimoMensajeAt: last ? (last['createdAt'] as Date) : new Date(),
      customFields: {},
      atributos: [],
      tagIds: [],
      createdAt: new Date(start),
      updatedAt: new Date(),
    });
    // Raw insert: keeps the historical `createdAt` instead of the `timestamps` default.
    await Message.collection.insertMany(messages);

    logger.info('Perf thread seeded.', {
      tenantId: tenantId.toString(),
      conversationId: clienteId.toString(),
      messages: messages.length,
    });
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err: unknown) => {
  logger.error('Perf thread seed failed.', { error: err instanceof Error ? err.message : String(err) });
  process.exitCode = 1;
});
