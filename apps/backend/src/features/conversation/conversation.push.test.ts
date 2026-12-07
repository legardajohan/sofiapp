import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import type { IMessageSource } from './conversation.mapper.js';

// MOB-02 (CA-6, CA-7, CA-8): which conversation events enqueue a push, for whom, and in what order.
const { mockPublish, mockEnqueue, calls } = vi.hoisted(() => {
  const calls: string[] = [];
  return {
    calls,
    mockPublish: vi.fn(async () => {
      calls.push('publish');
    }),
    mockEnqueue: vi.fn(() => {
      calls.push('push');
    }),
  };
});
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: mockPublish, subscribeRealtime: vi.fn() }));
vi.mock('../../services/push/push.enqueue.js', () => ({ enqueuePush: mockEnqueue }));
vi.mock('../../services/ai/ai-service.singleton.js', () => ({
  getAIService: () => ({ chat: vi.fn(), classify: vi.fn(), summarize: vi.fn() }),
}));

const { assignConversation, handoffConversation, notifyInboundMessage } = await import('./conversation.service.js');
const { crearUsuario } = await import('../users/user.test-helpers.js');
const { Cliente } = await import('../cliente/cliente.model.js');

const tenantId = new Types.ObjectId().toString();

async function cliente(overrides: Record<string, unknown> = {}): Promise<string> {
  const doc = await Cliente.create({
    tenantId: new Types.ObjectId(tenantId),
    metaUserId: `wa-${new Types.ObjectId().toString()}`,
    telefono: '3000000000',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    customFields: {},
    ...overrides,
  });
  return doc._id.toString();
}

function inbound(): IMessageSource {
  return {
    _id: new Types.ObjectId(),
    direccion: 'inbound',
    sender: 'user',
    tipo: 'texto',
    texto: 'hola',
    status: 'delivered',
    createdAt: new Date(),
  };
}

beforeEach(() => {
  mockPublish.mockClear();
  mockEnqueue.mockClear();
  calls.length = 0;
});

describe('inbound message push (CA-6)', () => {
  it('assigned conversation with the AI off → message.new to the advisor, after the realtime event', async () => {
    const asesor = await crearUsuario(tenantId);
    const clienteId = await cliente({ asesorId: new Types.ObjectId(asesor.id), iaHabilitada: false });

    await notifyInboundMessage(tenantId, clienteId, inbound());

    expect(mockEnqueue).toHaveBeenCalledWith(tenantId, asesor.id, { type: 'message.new', conversationId: clienteId });
    expect(calls).toEqual(['publish', 'push']);
  });

  it('unassigned, AI on or test conversation → no push', async () => {
    const asesor = await crearUsuario(tenantId);
    const sinAsignar = await cliente({ iaHabilitada: false });
    const conIa = await cliente({ asesorId: new Types.ObjectId(asesor.id), iaHabilitada: true });
    const prueba = await cliente({
      asesorId: new Types.ObjectId(asesor.id),
      iaHabilitada: false,
      esPrueba: true,
      pruebaOwnerId: new Types.ObjectId(asesor.id),
    });

    await notifyInboundMessage(tenantId, sinAsignar, inbound());
    await notifyInboundMessage(tenantId, conIa, inbound());
    await notifyInboundMessage(tenantId, prueba, inbound());

    expect(mockEnqueue).not.toHaveBeenCalled();
  });
});

describe('assignment and handoff push (CA-7)', () => {
  it('assigning a conversation pushes conversation.assigned to the new advisor, after the event', async () => {
    const actor = await crearUsuario(tenantId);
    const asesor = await crearUsuario(tenantId);
    const clienteId = await cliente();

    await assignConversation(tenantId, actor.id, clienteId, asesor.id);

    expect(mockEnqueue).toHaveBeenCalledWith(tenantId, asesor.id, {
      type: 'conversation.assigned',
      conversationId: clienteId,
    });
    expect(calls.at(-1)).toBe('push');
  });

  it('unassigning pushes nothing', async () => {
    const actor = await crearUsuario(tenantId);
    const asesor = await crearUsuario(tenantId);
    const clienteId = await cliente({ asesorId: new Types.ObjectId(asesor.id) });

    await assignConversation(tenantId, actor.id, clienteId, null);
    expect(mockEnqueue).not.toHaveBeenCalled();
  });

  it("Sofi's handoff to a new advisor pushes conversation.handoff", async () => {
    const asesor = await crearUsuario(tenantId);
    const clienteId = await cliente({ iaHabilitada: true });

    await handoffConversation(tenantId, clienteId, 'explicit_request', asesor.id);

    expect(mockEnqueue).toHaveBeenCalledWith(tenantId, asesor.id, {
      type: 'conversation.handoff',
      conversationId: clienteId,
    });
  });

  it('a handoff of a conversation that already had an advisor pushes nothing', async () => {
    const asesor = await crearUsuario(tenantId);
    const clienteId = await cliente({ iaHabilitada: true, asesorId: new Types.ObjectId(asesor.id) });

    await handoffConversation(tenantId, clienteId, 'explicit_request', asesor.id);
    expect(mockEnqueue).not.toHaveBeenCalled();
  });
});
