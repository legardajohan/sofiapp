import { Types } from 'mongoose';
import {
  countScoped,
  createScoped,
  findByIdScoped,
  findOneAndUpdateScoped,
  findOneScoped,
  findScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { Message } from '../message/message.model.js';
import { Cliente } from '../cliente/cliente.model.js';
import { findUsersByIds } from '../users/user.service.js';
import { MessageReport } from './message-report.model.js';
import type {
  CreateMessageReportDTO,
  IMessageReport,
  IMessageReportPage,
  IMessageReportResponse,
  ListMessageReportsQuery,
} from './message-report.types.js';

type ReportSource = IMessageReport & { _id: Types.ObjectId };

const DUPLICATE_KEY = 11000;

function isDuplicateKey(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === DUPLICATE_KEY;
}

/** Names and texts resolved in batch: one query per collection for the whole page. */
async function toResponses(tenantId: string, reports: ReportSource[]): Promise<IMessageReportResponse[]> {
  if (reports.length === 0) return [];
  const messageIds = reports.map((r) => r.messageId);
  const clienteIds = reports.map((r) => r.clienteId);
  const userIds = reports.flatMap((r) => [String(r.reportedBy), ...(r.reviewedBy ? [String(r.reviewedBy)] : [])]);

  const [messages, clientes, users] = await Promise.all([
    findScoped(Message, tenantId, { _id: { $in: messageIds } }).select({ texto: 1 }).lean(),
    findScoped(Cliente, tenantId, { _id: { $in: clienteIds } }).select({ nombre: 1 }).lean(),
    findUsersByIds(tenantId, userIds),
  ]);
  const textById = new Map(messages.map((m) => [String(m._id), m.texto ?? null]));
  const nameById = new Map(clientes.map((c) => [String(c._id), c.nombre ?? null]));
  const person = (id: Types.ObjectId): { id: string; nombre: string | null } => ({
    id: String(id),
    nombre: users.get(String(id))?.nombre ?? null,
  });

  return reports.map((r) => ({
    id: String(r._id),
    messageId: String(r.messageId),
    clienteId: String(r.clienteId),
    contactName: nameById.get(String(r.clienteId)) ?? null,
    messageText: textById.get(String(r.messageId)) ?? null,
    reason: r.reason,
    comment: r.comment ?? null,
    status: r.status,
    reportedBy: person(r.reportedBy),
    reviewedBy: r.reviewedBy ? person(r.reviewedBy) : null,
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

async function toResponse(tenantId: string, report: ReportSource): Promise<IMessageReportResponse> {
  const [response] = await toResponses(tenantId, [report]);
  if (!response) throw new AppError('Reporte no encontrado.', 404);
  return response;
}

/**
 * Reports an AI message (MOB-07). Only Sofi's messages (`sender: 'bot'`) can be reported: the rest
 * were written by people of the company or by the contact. A second report by the same user answers
 * with the first one, so a double tap never fails.
 */
export async function reportMessage(
  tenantId: string,
  userId: string,
  messageId: string,
  dto: CreateMessageReportDTO,
): Promise<{ report: IMessageReportResponse; created: boolean }> {
  // Another tenant's message is "not found", never "forbidden": its existence is not disclosed.
  const message = await findByIdScoped(Message, tenantId, messageId).lean();
  if (!message) throw new AppError('Mensaje no encontrado.', 404);
  if (message.sender !== 'bot') {
    throw new AppError('Solo se pueden reportar mensajes del asistente.', 422);
  }

  const filter = { messageId: message._id, reportedBy: new Types.ObjectId(userId) };
  const existing = await findOneScoped(MessageReport, tenantId, filter).lean();
  if (existing) return { report: await toResponse(tenantId, existing as ReportSource), created: false };

  try {
    const doc = await createScoped(MessageReport, tenantId, {
      ...filter,
      clienteId: message.clienteId,
      reason: dto.reason,
      ...(dto.comment ? { comment: dto.comment } : {}),
    });
    return { report: await toResponse(tenantId, doc.toObject() as ReportSource), created: true };
  } catch (error) {
    // Two taps at once: the unique index lets one through; the other answers with it.
    if (!isDuplicateKey(error)) throw error;
    const winner = await findOneScoped(MessageReport, tenantId, filter).lean();
    if (!winner) throw error;
    return { report: await toResponse(tenantId, winner as ReportSource), created: false };
  }
}

/** The tenant's reports, newest first, optionally by status. */
export async function listMessageReports(
  tenantId: string,
  query: ListMessageReportsQuery,
): Promise<IMessageReportPage> {
  const filter = query.status ? { status: query.status } : {};
  const [docs, total] = await Promise.all([
    findScoped(MessageReport, tenantId, filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    countScoped(MessageReport, tenantId, filter),
  ]);
  return {
    data: await toResponses(tenantId, docs as ReportSource[]),
    page: query.page,
    limit: query.limit,
    total,
  };
}

/** Marks a report as reviewed, recording who did it and when. */
export async function reviewMessageReport(
  tenantId: string,
  reviewerId: string,
  reportId: string,
): Promise<IMessageReportResponse> {
  const updated = await findOneAndUpdateScoped(
    MessageReport,
    tenantId,
    { _id: new Types.ObjectId(reportId) },
    { status: 'reviewed', reviewedBy: new Types.ObjectId(reviewerId), reviewedAt: new Date() },
    { new: true },
  ).lean();
  if (!updated) throw new AppError('Reporte no encontrado.', 404);
  return toResponse(tenantId, updated as ReportSource);
}
