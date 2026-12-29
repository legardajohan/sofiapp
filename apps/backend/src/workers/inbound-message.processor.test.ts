/**
 * La decisión de si Sofi responde a un mensaje entrante (HU-IA-02). Antes de esta HU no tenía
 * cobertura alguna: `inbound-message.processor.ts` exportaba un `Worker` ya construido y no se
 * podía invocar sin Redis.
 */
import { enableTenantForTest, setSubscriptionState } from '../features/billing/billing.test-helpers.js';
import * as enablement from '../features/billing/tenant-enablement.service.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Types } from 'mongoose';

const { mockAdd, mockMediaAdd, mockReplyFromIa, mockNotifyInbound, mockEjecutarFlujo } = vi.hoisted(
  () => ({
    mockAdd: vi.fn(),
    mockMediaAdd: vi.fn(),
    mockReplyFromIa: vi.fn(),
    mockNotifyInbound: vi.fn(),
    mockEjecutarFlujo: vi.fn(),
  }),
);

vi.mock('../config/queues.js', () => ({
  INBOUND_QUEUE_NAME: 'inbound-messages',
  AI_REPLY_QUEUE_NAME: 'ai-reply',
  AI_REPLY_JOB_NAME: 'auto-reply',
  KB_INDEX_QUEUE_NAME: 'kb-index',
  KB_INDEX_JOB_NAME: 'index-document',
  inboundQueue: { add: vi.fn() },
  kbIndexQueue: { add: vi.fn() },
  aiReplyQueue: { add: mockAdd },
  MEDIA_INGEST_QUEUE_NAME: 'media-ingest',
  MEDIA_INGEST_JOB: 'descargar',
  mediaIngestQueue: { add: mockMediaAdd },
}));

vi.mock('../features/conversation/conversation.service.js', () => ({
  replyFromIa: mockReplyFromIa,
  notifyInboundMessage: mockNotifyInbound,
}));

vi.mock('../features/flow/flow.runtime.service.js', () => ({ ejecutarFlujo: mockEjecutarFlujo }));

import { processInboundJob, ventanaJobId } from './inbound-message.processor.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { MENSAJE_SOLO_TEXTO } from './ai-reply.messages.js';
import { Cliente } from '../features/cliente/cliente.model.js';
import { Flow } from '../features/flow/flow.model.js';
import { Message } from '../features/message/message.model.js';
import { MetaIntegration } from '../features/channel/channel.model.js';
import { Tenant } from '../features/tenant/tenant.model.js';
import { createScoped } from '../repositories/base.repository.js';
import type { IClienteDocument } from '../features/cliente/cliente.types.js';
import type { IWhatsAppWebhookPayload } from '../features/webhook/webhook.types.js';

const PHONE_ID = 'phone-hu-ia-02';
const WA_ID = '573001112233';

function payload(
  mensajes: Array<{
    id: string;
    type: 'text' | 'image' | 'audio' | 'video' | 'document';
    body?: string;
    media?: { id: string; mime_type: string; caption?: string; filename?: string };
  }>,
): IWhatsAppWebhookPayload {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'entry-1',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '573000000000', phone_number_id: PHONE_ID },
              contacts: [{ profile: { name: 'Ana' }, wa_id: WA_ID }],
              messages: mensajes.map((m) => ({
                from: WA_ID,
                id: m.id,
                timestamp: `${Math.floor(Date.now() / 1000)}`,
                type: m.type,
                ...(m.body ? { text: { body: m.body } } : {}),
                ...(m.media ? { [m.type]: m.media } : {}),
              })),
            },
          },
        ],
      },
    ],
  };
}

async function crearTenantConCanal(): Promise<Types.ObjectId> {
  const tenant = await Tenant.create({
    nombre: 'Empresa HU-IA-02',
    slug: `hu-ia-02-${new Types.ObjectId().toString()}`,
    contacto: { email: 'ia02@t.com', telefono: '3000000000' },
  });
  await MetaIntegration.create({
    tenantId: tenant._id,
    canal: 'whatsapp',
    wabaId: 'waba-1',
    phoneNumberId: PHONE_ID,
    accessTokenEnc: 'x',
    activo: true,
  });
  await enableTenantForTest(tenant._id.toString());
  return tenant._id;
}

async function crearCliente(tenantId: Types.ObjectId, iaHabilitada: boolean): Promise<void> {
  await createScoped(Cliente, tenantId, {
    metaUserId: WA_ID,
    telefono: WA_ID,
    canalOrigen: 'whatsapp',
    iaHabilitada,
  });
}

describe('processInboundJob — decide si Sofi responde (HU-IA-02)', () => {
  let tenantId: Types.ObjectId;

  beforeEach(async () => {
    await Promise.all([
      Cliente.deleteMany({}),
      Message.deleteMany({}),
      MetaIntegration.deleteMany({}),
      Flow.deleteMany({}),
    ]);
    mockAdd.mockReset().mockResolvedValue(undefined);
    mockMediaAdd.mockReset().mockResolvedValue(undefined);
    mockReplyFromIa.mockReset().mockResolvedValue(undefined);
    mockNotifyInbound.mockReset().mockResolvedValue(undefined);
    mockEjecutarFlujo.mockReset().mockResolvedValue(undefined);
    tenantId = await crearTenantConCanal();
  });

  it.each([true, false])(
    'SALIR (iaHabilitada: %s) stores the opt-out and confirms instead of replying',
    async (iaHabilitada) => {
      await crearCliente(tenantId, iaHabilitada);
      const data = { tenantId: tenantId.toString(), payload: payload([{ id: 'wamid.out', type: 'text', body: 'SALIR' }]) };

      await processInboundJob(data);
      await processInboundJob(data); // Meta repeats the webhook

      expect((await Cliente.findOne({ tenantId }).lean())?.marketingOptOut).toBe(true);
      expect(mockAdd).not.toHaveBeenCalled();
      expect(mockReplyFromIa).toHaveBeenCalledTimes(1);
      expect(mockReplyFromIa.mock.calls[0]?.[2]).toContain('no volverás a recibir campañas');
      expect(await Message.countDocuments({ tenantId })).toBe(1);
    },
  );

  it('an opt-out survives a confirmation that cannot be sent', async () => {
    await crearCliente(tenantId, true);
    mockReplyFromIa.mockRejectedValue(new Error('window closed'));
    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.out2', type: 'text', body: 'Salir, por favor' }]),
    });
    expect((await Cliente.findOne({ tenantId }).lean())?.marketingOptOut).toBe(true);
  });

  it('an ambiguous message does not opt out and Sofi still answers', async () => {
    await crearCliente(tenantId, true);
    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.q', type: 'text', body: '¿A qué hora puedo salir?' }]),
    });
    expect((await Cliente.findOne({ tenantId }).lean())?.marketingOptOut).not.toBe(true);
    expect(mockAdd).toHaveBeenCalledTimes(1);
  });

  it('con iaHabilitada y texto encola un auto-reply', async () => {
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.1', type: 'text', body: '¿Cuál es el horario?' }]),
    });

    expect(mockAdd).toHaveBeenCalledTimes(1);
    expect(mockReplyFromIa).not.toHaveBeenCalled();
  });

  it('HU-MARK-05: un webhook reenviado no duplica el mensaje, ni notifica ni responde otra vez', async () => {
    await crearCliente(tenantId, true);
    const reenviado = payload([{ id: 'wamid.REENVIO', type: 'text', body: 'Hola' }]);

    await processInboundJob({ tenantId: tenantId.toString(), payload: reenviado });
    await processInboundJob({ tenantId: tenantId.toString(), payload: reenviado });

    expect(await Message.countDocuments({ tenantId, metaMessageId: 'wamid.REENVIO' })).toBe(1);
    expect(mockNotifyInbound).toHaveBeenCalledTimes(1);
    expect(mockAdd).toHaveBeenCalledTimes(1);
  });

  it('con iaHabilitada en false no encola nada ni manda acuse', async () => {
    await crearCliente(tenantId, false);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.2', type: 'text', body: '¿Cuál es el horario?' }]),
    });

    expect(mockAdd).not.toHaveBeenCalled();
    expect(mockReplyFromIa).not.toHaveBeenCalled();
  });

  it('tenant not enabled (ADR 0025): stores and notifies but does not auto-reply; checks once per change', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    const gate = vi.spyOn(enablement, 'isTenantEnabled');
    await setSubscriptionState(tenantId.toString(), { estado: 'vencida', vigenciaHasta: null });
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([
        { id: 'wamid.B1', type: 'text', body: 'Hola' },
        { id: 'wamid.B2', type: 'audio' },
        { id: 'wamid.B3', type: 'text', body: '¿Siguen ahí?' },
      ]),
    });

    expect(await Message.countDocuments({ tenantId })).toBe(3);
    expect(mockNotifyInbound).toHaveBeenCalledTimes(3);
    expect(mockAdd).not.toHaveBeenCalled();
    expect(mockEjecutarFlujo).not.toHaveBeenCalled();
    expect(mockReplyFromIa).not.toHaveBeenCalled();
    expect(gate).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith('worker: job skipped, tenant not enabled', {
      tenantId: tenantId.toString(),
      queue: 'inbound-message',
      reason: 'tenant_not_enabled',
    });
    gate.mockRestore();
    info.mockRestore();
  });

  it('enablement check throwing: message is stored, no auto-reply is queued and the job does not fail', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const gate = vi.spyOn(enablement, 'isTenantEnabled').mockRejectedValue(new Error('db down'));
    await crearCliente(tenantId, true);

    await expect(
      processInboundJob({
        tenantId: tenantId.toString(),
        payload: payload([{ id: 'wamid.G1', type: 'text', body: 'Hola' }]),
      }),
    ).resolves.toBeUndefined();

    expect(await Message.countDocuments({ tenantId, metaMessageId: 'wamid.G1' })).toBe(1);
    expect(mockNotifyInbound).toHaveBeenCalledTimes(1);
    expect(mockAdd).not.toHaveBeenCalled();
    expect(mockEjecutarFlujo).not.toHaveBeenCalled();
    expect(mockReplyFromIa).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    gate.mockRestore();
    error.mockRestore();
  });

  it('un audio no encola auto-reply pero sí acusa recibo, en vez de callar', async () => {
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.3', type: 'audio' }]),
    });

    expect(mockAdd).not.toHaveBeenCalled();
    expect(mockReplyFromIa).toHaveBeenCalledTimes(1);
    expect(mockReplyFromIa.mock.calls[0]?.[2]).toBe(MENSAJE_SOLO_TEXTO);
  });

  it('dos mensajes no textuales seguidos no repiten el acuse', async () => {
    await crearCliente(tenantId, true);
    // El acuse se detecta por el último mensaje del hilo, así que hay que persistirlo:
    // `replyFromIa` está mockeado y no escribe nada por sí solo.
    mockReplyFromIa.mockImplementation(async (t: string, c: string, texto: string) => {
      await createScoped(Message, t, {
        clienteId: new Types.ObjectId(c),
        canal: 'whatsapp',
        direccion: 'outbound',
        sender: 'bot',
        tipo: 'texto',
        texto,
        status: 'sent',
      } as unknown as Record<string, unknown>);
    });

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.4', type: 'audio' }]),
    });
    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.5', type: 'image' }]),
    });

    expect(mockReplyFromIa).toHaveBeenCalledTimes(1);
  });

  it('si el cliente escribe entre dos audios, el acuse vuelve a tener sentido y se repite', async () => {
    await crearCliente(tenantId, true);
    mockReplyFromIa.mockImplementation(async (t: string, c: string, texto: string) => {
      await createScoped(Message, t, {
        clienteId: new Types.ObjectId(c),
        canal: 'whatsapp',
        direccion: 'outbound',
        sender: 'bot',
        tipo: 'texto',
        texto,
        status: 'sent',
      } as unknown as Record<string, unknown>);
    });

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.12', type: 'audio' }]),
    });
    // El cliente sí escribe: su texto pasa a ser lo último dicho con palabras.
    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.13', type: 'text', body: 'perdón, te escribo' }]),
    });
    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.14', type: 'audio' }]),
    });

    expect(mockReplyFromIa).toHaveBeenCalledTimes(2);
  });

  it('con iaHabilitada en false un audio tampoco recibe acuse', async () => {
    await crearCliente(tenantId, false);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.6', type: 'audio' }]),
    });

    expect(mockReplyFromIa).not.toHaveBeenCalled();
  });

  it('un texto vacío se trata como no-texto: acusa, no encola', async () => {
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.7', type: 'text', body: '' }]),
    });

    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('el job se encola con el delay de la ventana y con recibidoEn', async () => {
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.8', type: 'text', body: 'Hola' }]),
    });

    const [, data, opts] = mockAdd.mock.calls[0] as [string, { recibidoEn: number }, { delay: number; jobId: string; attempts: number }];
    expect(opts.delay).toBe(env.AI_REPLY_WINDOW_MS);
    expect(opts.attempts).toBe(1);
    expect(typeof data.recibidoEn).toBe('number');
    expect(opts.jobId).toContain(tenantId.toString());
  });

  it('si encolar falla, la ingesta NO se cae: el mensaje ya está guardado y notificado', async () => {
    // HT-AI-02: un fallo aquí dejaba el job de ingesta en `failed` pese a que el mensaje había
    // entrado bien. Ahora el fallo se aísla.
    await crearCliente(tenantId, true);
    mockAdd.mockRejectedValue(new Error('Custom Id cannot contain :'));

    await expect(
      processInboundJob({
        tenantId: tenantId.toString(),
        payload: payload([{ id: 'wamid.err1', type: 'text', body: 'Hola' }]),
      }),
    ).resolves.toBeUndefined();

    expect(mockNotifyInbound).toHaveBeenCalledTimes(1);
    expect(await Message.countDocuments({ metaMessageId: 'wamid.err1' })).toBe(1);
  });

  it('ese fallo se registra en nivel error, con tenant y cliente', async () => {
    // Sin la cola de fallidos, este log es el único rastro que queda.
    await crearCliente(tenantId, true);
    mockAdd.mockRejectedValue(new Error('boom'));
    const error = vi.spyOn(logger, 'error');

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.err2', type: 'text', body: 'Hola' }]),
    });

    expect(error).toHaveBeenCalledWith(
      'La respuesta automática falló en un mensaje entrante',
      expect.objectContaining({ tenantId: tenantId.toString(), error: expect.stringContaining('boom') }),
    );
    error.mockRestore();
  });

  it('un fallo del acuse tampoco tumba la ingesta de un audio', async () => {
    await crearCliente(tenantId, true);
    mockReplyFromIa.mockRejectedValue(new Error('WhatsApp caído'));

    await expect(
      processInboundJob({
        tenantId: tenantId.toString(),
        payload: payload([{ id: 'wamid.err3', type: 'audio' }]),
      }),
    ).resolves.toBeUndefined();

    expect(await Message.countDocuments({ metaMessageId: 'wamid.err3' })).toBe(1);
  });

  it('una ráfaga de tres mensajes comparte un único jobId', async () => {
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([
        { id: 'wamid.9', type: 'text', body: 'Hola' },
        { id: 'wamid.10', type: 'text', body: 'una pregunta' },
        { id: 'wamid.11', type: 'text', body: '¿cuánto cuesta?' },
      ]),
    });

    // Se llama tres veces —una por mensaje—, pero BullMQ deduplica por `jobId`: los tres comparten
    // ventana, así que solo el primero crea job y la ráfaga recibe UNA respuesta.
    const jobIds = mockAdd.mock.calls.map((c) => (c[2] as { jobId: string }).jobId);
    expect(jobIds).toHaveLength(3);
    expect(new Set(jobIds).size).toBe(1);
  });
});

/**
 * El contrato que BullMQ impone al `jobId` personalizado, y que ningún mock puede verificar:
 * `vi.mock` sustituye `aiReplyQueue` por un `vi.fn()` que acepta cualquier cosa, así que el resto
 * de la suite pasa aunque el id sea inválido. Eso fue HT-AI-02: el auto-reply llevaba muerto en
 * producción con la suite entera en verde.
 *
 * Las dos reglas se replican **verbatim** desde `bullmq@5.79.2`,
 * `dist/cjs/classes/job.js:1041-1051` (`Job.validateOptions`). Se replican y no se invocan porque
 * `validateOptions` es un método de instancia: construir un `Job` exige el `createScripts` interno
 * de una `Queue` real, y `Queue.add` exige una conexión a Redis. Atarse a esa maquinaria haría el
 * test frágil frente a un upgrade menor de BullMQ, por motivos ajenos a este contrato.
 *
 * Al actualizar BullMQ, contrastar contra esas líneas. Su propio código anuncia que endurecerá la
 * regla de los dos puntos: `TODO: replace this check in next breaking check with include(':')`.
 */
function bullmqRechazaElJobId(jobId: string): string | null {
  if (`${parseInt(jobId, 10)}` === jobId) return 'Custom Id cannot be integers';
  if (jobId.includes(':') && jobId.split(':').length !== 3) return 'Custom Id cannot contain :';
  return null;
}

describe('ventanaJobId — contrato del identificador con BullMQ (HT-AI-02)', () => {
  const tenantId = new Types.ObjectId().toString();
  const clienteId = new Types.ObjectId().toString();
  const ahora = 1_700_000_000_000;

  it('el id NO contiene dos puntos', () => {
    // La regresión de HT-AI-02. `ai-reply:tenant:cliente:ventana` hacía que `aiReplyQueue.add`
    // lanzara y el auto-reply no se encolara nunca.
    expect(ventanaJobId(tenantId, clienteId, ahora)).not.toContain(':');
  });

  it('BullMQ aceptaría el id que generamos', () => {
    expect(bullmqRechazaElJobId(ventanaJobId(tenantId, clienteId, ahora))).toBeNull();
  });

  it('el id nunca es un entero puro: el prefijo lo garantiza', () => {
    // La otra regla de validateOptions, que se cumple sola gracias al prefijo `ai-reply`.
    const id = ventanaJobId(tenantId, clienteId, ahora);
    expect(`${parseInt(id, 10)}`).not.toBe(id);
  });

  it('sigue siendo válido en los bordes: ventana 0 y ObjectId reales', () => {
    const enElOrigen = ventanaJobId(tenantId, clienteId, 0);
    expect(bullmqRechazaElJobId(enElOrigen)).toBeNull();
    expect(enElOrigen).not.toContain(':');
  });

  it('el detector replicado sí caza el formato viejo, así que no es un test vacío', () => {
    // Sin esto, `bullmqRechazaElJobId` podría estar devolviendo null siempre y nadie lo notaría.
    expect(bullmqRechazaElJobId(`ai-reply:${tenantId}:${clienteId}:1`)).toBe(
      'Custom Id cannot contain :',
    );
    expect(bullmqRechazaElJobId('12345')).toBe('Custom Id cannot be integers');
  });
});

describe('ventanaJobId — aislamiento y agrupación', () => {
  const clienteId = new Types.ObjectId().toString();
  const ahora = 1_700_000_000_000;

  it('el mismo cliente en la misma ventana comparte id', () => {
    const a = ventanaJobId('tenant-a', clienteId, ahora);
    const b = ventanaJobId('tenant-a', clienteId, ahora + env.AI_REPLY_WINDOW_MS - 1);
    expect(a).toBe(b);
  });

  it('la ventana siguiente produce otro id, para que un mensaje posterior no se pierda', () => {
    const a = ventanaJobId('tenant-a', clienteId, ahora);
    const b = ventanaJobId('tenant-a', clienteId, ahora + env.AI_REPLY_WINDOW_MS);
    expect(a).not.toBe(b);
  });

  it('dos clientes distintos del mismo tenant no comparten ventana', () => {
    const a = ventanaJobId('tenant-a', clienteId, ahora);
    const b = ventanaJobId('tenant-a', new Types.ObjectId().toString(), ahora);
    expect(a).not.toBe(b);
  });

  it('AISLAMIENTO: el mismo clienteId en dos tenants nunca comparte ventana', () => {
    const a = ventanaJobId('tenant-a', clienteId, ahora);
    const b = ventanaJobId('tenant-b', clienteId, ahora);
    expect(a).not.toBe(b);
  });
});

/**
 * Sofi (HU-IA-01/02) y el motor de flujos (HU-FLOW-01/02/03) llegaron por ramas distintas y ambos
 * cuelgan de la misma guarda `iaHabilitada`. Si los dos contestaran, el cliente recibiría dos
 * respuestas al mismo mensaje: estos tests fijan que manda uno solo, y cuál.
 */
describe('processInboundJob — flujo activo y Sofi no contestan a la vez', () => {
  let tenantId: Types.ObjectId;

  async function crearFlujoActivo(): Promise<void> {
    await createScoped(Flow, tenantId, {
      nombre: 'Bienvenida',
      nodos: [
        {
          id: 'n1',
          tipo: 'mensaje',
          posicion: { x: 0, y: 0 },
          config: { texto: 'Hola, ¿en qué te ayudo?' },
        },
      ],
      aristas: [],
      entrada: 'n1',
      estado: 'publicado',
      activo: true,
    });
  }

  beforeEach(async () => {
    await Promise.all([
      Cliente.deleteMany({}),
      Message.deleteMany({}),
      MetaIntegration.deleteMany({}),
      Flow.deleteMany({}),
    ]);
    mockAdd.mockReset().mockResolvedValue(undefined);
    mockMediaAdd.mockReset().mockResolvedValue(undefined);
    mockReplyFromIa.mockReset().mockResolvedValue(undefined);
    mockNotifyInbound.mockReset().mockResolvedValue(undefined);
    mockEjecutarFlujo.mockReset().mockResolvedValue(undefined);
    tenantId = await crearTenantConCanal();
  });

  it('con un flujo activo manda el flujo: Sofi no encola auto-reply', async () => {
    await crearFlujoActivo();
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.f1', type: 'text', body: 'hola' }]),
    });

    expect(mockEjecutarFlujo).toHaveBeenCalledTimes(1);
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('el flujo recibe el texto y el metaMessageId, que es su llave de idempotencia', async () => {
    await crearFlujoActivo();
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.f2', type: 'text', body: 'quiero precios' }]),
    });

    expect(mockEjecutarFlujo).toHaveBeenCalledWith(
      tenantId.toString(),
      expect.any(String),
      'quiero precios',
      'wamid.f2',
    );
  });

  it('flujo activo con trigger no cumplido (HU-FLOW-04): contesta Sofi', async () => {
    await crearFlujoActivo();
    await crearCliente(tenantId, true);
    mockEjecutarFlujo.mockResolvedValue('trigger_no_cumplido');

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.f6', type: 'text', body: 'hola buenas' }]),
    });

    expect(mockEjecutarFlujo).toHaveBeenCalledTimes(1);
    expect(mockAdd).toHaveBeenCalledTimes(1);
  });

  it('flujo activo que atiende (o corta por idempotencia/asesor): Sofi no entra de rebote', async () => {
    await crearFlujoActivo();
    await crearCliente(tenantId, true);
    mockEjecutarFlujo.mockResolvedValue('atendido');

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.f7', type: 'text', body: 'hola' }]),
    });

    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('sin flujo activo contesta Sofi, y el motor de flujos ni se toca', async () => {
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.f3', type: 'text', body: 'hola' }]),
    });

    expect(mockEjecutarFlujo).not.toHaveBeenCalled();
    expect(mockAdd).toHaveBeenCalledTimes(1);
  });

  it('un flujo activo pero `iaHabilitada` en false no dispara ninguno de los dos', async () => {
    // Un asesor tomó la conversación: la guarda es anterior a la elección de motor.
    await crearFlujoActivo();
    await crearCliente(tenantId, false);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.f4', type: 'text', body: '¿sigue ahí?' }]),
    });

    expect(mockEjecutarFlujo).not.toHaveBeenCalled();
    expect(mockAdd).not.toHaveBeenCalled();
    expect(mockNotifyInbound).toHaveBeenCalledTimes(1);
  });

  it('con flujo activo, un audio no recibe el acuse de solo-texto de Sofi', async () => {
    // El acuse es de Sofi; si contesta el flujo, es él quien decide qué hacer con un no-texto.
    await crearFlujoActivo();
    await crearCliente(tenantId, true);

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.f5', type: 'audio' }]),
    });

    expect(mockReplyFromIa).not.toHaveBeenCalled();
    expect(mockEjecutarFlujo).toHaveBeenCalledTimes(1);
  });
});

/**
 * El silencio tras un handoff sale gratis: `handoffConversation` apaga `iaHabilitada` y las guardas
 * que ya existían hacen el resto. Precisamente por eso hacen falta estos dos tests — si alguien
 * moviera esas guardas, Sofi volvería a hablar en un hilo que ya lleva una persona, y nada más en
 * la suite lo detectaría.
 */
describe('processInboundJob — tras un handoff, Sofi se calla (HU-IA-03)', () => {
  let tenantId: Types.ObjectId;

  async function crearClienteTransferido(): Promise<void> {
    await createScoped(Cliente, tenantId, {
      metaUserId: WA_ID,
      telefono: WA_ID,
      canalOrigen: 'whatsapp',
      iaHabilitada: false,
      handoffAt: new Date(),
      handoffMotivo: 'explicit_request',
    });
  }

  beforeEach(async () => {
    await Promise.all([
      Cliente.deleteMany({}),
      Message.deleteMany({}),
      MetaIntegration.deleteMany({}),
    ]);
    mockAdd.mockReset().mockResolvedValue(undefined);
    mockMediaAdd.mockReset().mockResolvedValue(undefined);
    mockReplyFromIa.mockReset().mockResolvedValue(undefined);
    mockNotifyInbound.mockReset().mockResolvedValue(undefined);
    tenantId = await crearTenantConCanal();
  });

  it('un mensaje de texto nuevo no encola auto-reply', async () => {
    await crearClienteTransferido();

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.h1', type: 'text', body: '¿sigue ahí?' }]),
    });

    expect(mockAdd).not.toHaveBeenCalled();
    // Pero el mensaje sí se guarda y sube a la bandeja: es lo que el asesor tiene que leer.
    expect(mockNotifyInbound).toHaveBeenCalledTimes(1);
  });

  it('una nota de voz tampoco recibe el acuse de solo-texto', async () => {
    await crearClienteTransferido();

    await processInboundJob({
      tenantId: tenantId.toString(),
      payload: payload([{ id: 'wamid.h2', type: 'audio' }]),
    });

    expect(mockReplyFromIa).not.toHaveBeenCalled();
    expect(mockAdd).not.toHaveBeenCalled();
  });
});
