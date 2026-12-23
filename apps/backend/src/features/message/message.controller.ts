import type { RequestHandler } from 'express';
import { idempotencyScopeOf } from '../../services/idempotency/idempotency.service.js';
import { sendMessage, sendTemplateMessage } from './message.service.js';
import type { ISendMessageDto, ISendTemplateDto } from './message.types.js';

export const sendController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const dto = req.body as ISendMessageDto;
  const message = await sendMessage(tenantId, dto, 'asesor');
  res.status(200).json({ id: message._id, status: message.status });
};

export const sendTemplateController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const idempotency = idempotencyScopeOf(tenantId, req.user!.sub, req.get('Idempotency-Key'));
  const result = await sendTemplateMessage(tenantId, req.body as ISendTemplateDto, idempotency);
  res.status(200).json(result);
};
