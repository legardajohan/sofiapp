import type { Request, Response } from 'express';
import { listarPlanesPagables } from './billing-catalogo.service.js';
import { consultarIntento, crearIntento, listarPagos } from './billing-intento.service.js';
import { guardarPerfilFiscal, obtenerPerfilFiscal } from './billing-perfil.service.js';
import { obtenerTerminos } from './billing-terminos.service.js';
import { obtenerSuscripcionTenant } from './billing-suscripcion.service.js';
import type { CrearIntentoDTO, GuardarPerfilFiscalDTO } from './billing.types.js';

// Controllers delgados: el `tenantId` sale SIEMPRE del token (regla 2).

export async function listarPlanesController(_req: Request, res: Response): Promise<void> {
  res.json(await listarPlanesPagables());
}

export async function obtenerSuscripcionController(req: Request, res: Response): Promise<void> {
  res.json(await obtenerSuscripcionTenant(req.user!.tenantId!.toString()));
}

export async function obtenerPerfilFiscalController(req: Request, res: Response): Promise<void> {
  res.json(await obtenerPerfilFiscal(req.user!.tenantId!.toString()));
}

export async function guardarPerfilFiscalController(req: Request, res: Response): Promise<void> {
  const dto = req.body as GuardarPerfilFiscalDTO;
  res.json(await guardarPerfilFiscal(req.user!.tenantId!.toString(), dto));
}

export async function obtenerTerminosController(_req: Request, res: Response): Promise<void> {
  res.json(await obtenerTerminos());
}

export async function crearIntentoController(req: Request, res: Response): Promise<void> {
  const datos = await crearIntento(
    req.user!.tenantId!.toString(),
    { userId: req.user!.sub, ip: req.ip ?? 'desconocida' },
    req.body as CrearIntentoDTO,
  );
  res.status(201).json(datos);
}

export async function consultarIntentoController(req: Request, res: Response): Promise<void> {
  const reference = String(req.params['reference']);
  res.json(await consultarIntento(req.user!.tenantId!.toString(), reference));
}

export async function listarPagosController(req: Request, res: Response): Promise<void> {
  const { page, limit } = req.validatedQuery as { page: number; limit: number };
  res.json(await listarPagos(req.user!.tenantId!.toString(), page, limit));
}
