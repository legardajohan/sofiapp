import type { Request, Response } from 'express';
import { recibirEventoWompi } from './wompi-webhook.service.js';

export async function recibirEventoWompiController(req: Request, res: Response): Promise<void> {
  await recibirEventoWompi(req.body, req.header('x-event-checksum') ?? undefined);
  res.sendStatus(200);
}
