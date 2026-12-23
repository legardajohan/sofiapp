import { describe, it, expect, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import { createScoped, findByIdScoped } from '../../src/repositories/base.repository.js';
import { Message } from '../../src/features/message/message.model.js';
import { MessageReport } from '../../src/features/message-report/message-report.model.js';
import {
  listMessageReports,
  reportMessage,
  reviewMessageReport,
} from '../../src/features/message-report/message-report.service.js';

// MOB-07: reports of AI messages never cross tenants.

const tenantA = new Types.ObjectId();
const tenantB = new Types.ObjectId();
const userA = new Types.ObjectId().toString();
const userB = new Types.ObjectId().toString();

async function aiMessage(tenantId: Types.ObjectId, sender: 'bot' | 'agent' = 'bot'): Promise<string> {
  const doc = await createScoped(Message, tenantId, {
    clienteId: new Types.ObjectId(),
    metaMessageId: `wamid.${new Types.ObjectId().toString()}`,
    canal: 'whatsapp',
    direccion: 'outbound',
    sender,
    tipo: 'texto',
    texto: 'Respuesta de Sofi',
    status: 'sent',
  });
  return String(doc._id);
}

const page = { page: 1, limit: 20 };

describe('MOB-07 — multi-tenant isolation of message reports', () => {
  let messageA: string;

  beforeEach(async () => {
    await Promise.all([Message.deleteMany({}), MessageReport.deleteMany({})]);
    messageA = await aiMessage(tenantA);
  });

  it('reporting another tenant’s message answers 404 and records nothing', async () => {
    await expect(reportMessage(tenantB.toString(), userB, messageA, { reason: 'offensive' })).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(await MessageReport.countDocuments({})).toBe(0);
  });

  it('each tenant lists only its own reports', async () => {
    await reportMessage(tenantA.toString(), userA, messageA, { reason: 'incorrect' });
    const messageB = await aiMessage(tenantB);
    await reportMessage(tenantB.toString(), userB, messageB, { reason: 'offensive' });

    const listA = await listMessageReports(tenantA.toString(), page);
    const listB = await listMessageReports(tenantB.toString(), page);
    expect(listA.data.map((r) => r.messageId)).toEqual([messageA]);
    expect(listB.data.map((r) => r.messageId)).toEqual([messageB]);
  });

  it('reviewing another tenant’s report answers 404 and leaves it open', async () => {
    const { report } = await reportMessage(tenantA.toString(), userA, messageA, { reason: 'incorrect' });
    await expect(reviewMessageReport(tenantB.toString(), userB, report.id)).rejects.toMatchObject({ statusCode: 404 });
    const stored = await findByIdScoped(MessageReport, tenantA, report.id).lean();
    expect(stored?.status).toBe('open');
  });
});

describe('MOB-07 — reporting rules', () => {
  beforeEach(async () => {
    await Promise.all([Message.deleteMany({}), MessageReport.deleteMany({})]);
  });

  it('only AI messages can be reported', async () => {
    const human = await aiMessage(tenantA, 'agent');
    await expect(reportMessage(tenantA.toString(), userA, human, { reason: 'offensive' })).rejects.toMatchObject({
      statusCode: 422,
    });
  });

  it('a second report by the same user returns the first one', async () => {
    const id = await aiMessage(tenantA);
    const first = await reportMessage(tenantA.toString(), userA, id, { reason: 'offensive', comment: 'Grosero' });
    const again = await reportMessage(tenantA.toString(), userA, id, { reason: 'incorrect' });
    expect(first.created).toBe(true);
    expect(again.created).toBe(false);
    expect(again.report.id).toBe(first.report.id);
    expect(again.report.reason).toBe('offensive');
    expect(first.report.messageText).toBe('Respuesta de Sofi');
  });

  it('reviewing records who and when', async () => {
    const id = await aiMessage(tenantA);
    const { report } = await reportMessage(tenantA.toString(), userA, id, { reason: 'incorrect' });
    const reviewed = await reviewMessageReport(tenantA.toString(), userB, report.id);
    expect(reviewed.status).toBe('reviewed');
    expect(reviewed.reviewedBy?.id).toBe(userB);
    expect(reviewed.reviewedAt).not.toBeNull();
    const open = await listMessageReports(tenantA.toString(), { ...page, status: 'open' });
    expect(open.total).toBe(0);
  });
});
