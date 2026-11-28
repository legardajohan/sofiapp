import type { Request, Response } from 'express';
import { obtenerEstadoIntegracion, probarConexion } from './billing-admin.service.js';

export function obtenerEstadoIntegracionController(_req: Request, res: Response): void {
  res.json(obtenerEstadoIntegracion());
}

export async function probarConexionController(_req: Request, res: Response): Promise<void> {
  res.json(await probarConexion());
}
