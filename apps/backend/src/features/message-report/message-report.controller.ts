import type { RequestHandler } from 'express';
import { listMessageReports, reportMessage, reviewMessageReport } from './message-report.service.js';
import type { CreateMessageReportDTO, ListMessageReportsQuery } from './message-report.types.js';

export const reportMessageController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const { report, created } = await reportMessage(
    tenantId,
    req.user!.sub,
    req.params['id'] as string,
    req.body as CreateMessageReportDTO,
  );
  res.status(created ? 201 : 200).json(report);
};

export const listMessageReportsController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.json(await listMessageReports(tenantId, req.validatedQuery as unknown as ListMessageReportsQuery));
};

export const reviewMessageReportController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.json(await reviewMessageReport(tenantId, req.user!.sub, req.params['id'] as string));
};
