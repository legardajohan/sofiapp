import mongoose, { type ClientSession, type Types } from 'mongoose';
import { PERIODOS_COBRO } from '@sofiapp/shared';
import { Plan } from './plan.model.js';
import { AppError } from '../../utils/AppError.js';
import { getSettings } from '../platform-settings/platform-settings.service.js';
import { construirFotografiaFinanciera } from '../../services/pricing/plan-costing.service.js';
import { computePlanSavings } from '../../services/pricing/plan-savings.util.js';
import { comparePlansByTier } from './plan.sort.js';
import { Tenant } from '../tenant/tenant.model.js';
import { ADMINISTRADORES_SUPERAN_USUARIOS } from './plan.validation.js';
import type {
  CreatePlanDTO,
  UpdatePlanDTO,
  IPlanResponse,
  IPlanDocument,
  IPlanLimites,
  PreciosPlanResponse,
} from './plan.types.js';

// `Plan` es catálogo GLOBAL: NO usa el repositorio *Scoped (no tiene `tenantId`).
// Excepción de superadmin, análoga al CRUD de `Tenant`.

function mapPrecios(doc: IPlanDocument): PreciosPlanResponse {
  const out = {} as PreciosPlanResponse;
  for (const p of PERIODOS_COBRO) {
    const v = doc.precios?.[p];
    out[p] = v === undefined || v === null ? null : v.toString();
  }
  return out;
}

export function mapPlanToResponse(doc: IPlanDocument): IPlanResponse {
  const precios = mapPrecios(doc);
  return {
    _id: doc._id.toString(),
    nombre: doc.nombre,
    descripcion: doc.descripcion,
    limites: {
      usuarios: doc.limites.usuarios,
      administradores: doc.limites.administradores,
      mensajesMes: doc.limites.mensajesMes,
      leads: doc.limites.leads,
      campanasMes: doc.limites.campanasMes,
    },
    perfilesPermitidos: doc.perfilesPermitidos ?? [],
    precio: doc.precio,
    precios,
    pagable: doc.activo && PERIODOS_COBRO.some((p) => precios[p] !== null),
    costoEstimado: doc.costoEstimado,
    activo: doc.activo,
    numeroVersion: doc.numeroVersion ?? 1,
    fotografiaFinanciera: doc.fotografiaFinanciera,
    tier: doc.tier ?? null,
    featured: doc.featured ?? false,
    savingsPct: computePlanSavings(doc.precios),
    createdAt: (doc as unknown as { createdAt: Date }).createdAt.toISOString(),
    updatedAt: (doc as unknown as { updatedAt: Date }).updatedAt.toISOString(),
  };
}

export async function listPlans(filter: { activo?: boolean } = {}): Promise<IPlanResponse[]> {
  const query = filter.activo === undefined ? {} : { activo: filter.activo };
  // Sorted in memory: Mongo would put plans without `tier` first. The catalog is a few documents.
  const docs = await Plan.find(query).lean<IPlanDocument[]>();
  return docs.sort(comparePlansByTier).map(mapPlanToResponse);
}

const FEATURED_COLLISION_MESSAGE =
  'Otro plan se marcó como destacado al mismo tiempo. Vuelve a intentarlo.';

function isFeaturedIndexCollision(err: unknown): boolean {
  const e = err as { code?: number; keyPattern?: Record<string, unknown> };
  return e.code === 11000 && e.keyPattern?.['featured'] !== undefined;
}

/**
 * ADR 0024 §2: marking a plan as featured un-features the others in the same transaction.
 * Without `featured: true` the write runs as is. Two concurrent marks collide on the partial
 * unique index; the loser gets a 409 instead of a 500.
 */
async function withFeaturedExclusive<T>(
  planId: Types.ObjectId | string,
  featured: boolean | undefined,
  write: (session: ClientSession | undefined) => Promise<T>,
): Promise<T> {
  if (featured !== true) return write(undefined);

  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      await Plan.updateMany(
        { _id: { $ne: planId }, featured: true },
        { $set: { featured: false } },
        { session },
      );
      result = await write(session);
    });
    return result as T;
  } catch (err) {
    if (isFeaturedIndexCollision(err)) throw new AppError(FEATURED_COLLISION_MESSAGE, 409);
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Aplica el máximo técnico GLOBAL de administradores por plan. Es el ÚNICO punto donde vive el
 * tope: `PlatformSettings.maxAdministradoresPorPlan` (configurable por el superadmin, no hardcodeado).
 */
async function assertAdministradoresWithinPlatformMax(
  administradores: number | undefined,
): Promise<void> {
  if (administradores === undefined) return;
  const { maxAdministradoresPorPlan } = await getSettings();
  if (administradores > maxAdministradoresPorPlan) {
    throw new AppError(
      `La cantidad de administradores (${administradores}) supera el máximo técnico por plan (${maxAdministradoresPorPlan}).`,
      422,
    );
  }
}

export async function createPlan(dto: CreatePlanDTO): Promise<IPlanResponse> {
  await assertAdministradoresWithinPlatformMax(dto.limites.administradores);

  const existing = await Plan.findOne({ nombre: dto.nombre }).lean();
  if (existing) throw new AppError('Ya existe un plan con ese nombre.', 409);

  // Fotografía de referencia (best-effort: null si aún no hay TRM; no bloquea la creación).
  const fotografiaFinanciera = await construirFotografiaFinanciera({
    administradores: dto.limites.administradores,
    precioUsd: dto.precio,
  });

  const planId = new mongoose.Types.ObjectId();
  const plan = await withFeaturedExclusive(planId, dto.featured, async (session) => {
    const [created] = await Plan.create(
      [
        {
          ...dto,
          _id: planId,
          activo: dto.activo ?? true,
          numeroVersion: 1,
          ...(fotografiaFinanciera ? { fotografiaFinanciera } : {}),
        },
      ],
      session ? { session } : {},
    );
    return created as IPlanDocument;
  });
  return mapPlanToResponse(plan);
}

/**
 * Genera una NUEVA VERSIÓN del plan (acción explícita del superadmin): incrementa `numeroVersion`
 * y recalcula la fotografía con la TRM vigente en ese momento. Los tenants ya contratados NO se
 * ven afectados (su precio vive congelado en el propio tenant — CA-24).
 */
export async function nuevaVersionPlan(id: string): Promise<IPlanResponse> {
  const plan = await Plan.findById(id).lean<IPlanDocument>();
  if (!plan) throw new AppError('Plan no encontrado.', 404);

  const fotografiaFinanciera = await construirFotografiaFinanciera({
    administradores: plan.limites.administradores,
    precioUsd: plan.precio,
  });

  const update: Record<string, unknown> = { $inc: { numeroVersion: 1 } };
  if (fotografiaFinanciera) update['$set'] = { fotografiaFinanciera };

  const updated = await Plan.findByIdAndUpdate(id, update, { new: true }).lean<IPlanDocument>();
  if (!updated) throw new AppError('Plan no encontrado.', 404);
  return mapPlanToResponse(updated);
}

/** AUTH-05: en un update parcial, compara contra los límites ya guardados. */
async function assertAdministradoresNoSuperanUsuarios(
  id: string,
  limites: UpdatePlanDTO['limites'],
): Promise<void> {
  if (limites?.usuarios === undefined && limites?.administradores === undefined) return;
  const actual = await Plan.findById(id).select('limites').lean<Pick<IPlanDocument, 'limites'>>();
  if (!actual) return; // el 404 lo da el update
  const usuarios = limites.usuarios ?? actual.limites.usuarios;
  const administradores = limites.administradores ?? actual.limites.administradores;
  if (administradores > usuarios) throw new AppError(ADMINISTRADORES_SUPERAN_USUARIOS, 400);
}

export async function updatePlan(id: string, dto: UpdatePlanDTO): Promise<IPlanResponse> {
  await assertAdministradoresWithinPlatformMax(dto.limites?.administradores);
  await assertAdministradoresNoSuperanUsuarios(id, dto.limites);

  if (dto.nombre !== undefined) {
    const dup = await Plan.findOne({ nombre: dto.nombre, _id: { $ne: id } }).lean();
    if (dup) throw new AppError('Ya existe un plan con ese nombre.', 409);
  }

  // `$set` con notación de punto para no pisar el subdocumento `limites` completo.
  const update: Record<string, unknown> = {};
  if (dto.nombre !== undefined) update['nombre'] = dto.nombre;
  if (dto.descripcion !== undefined) update['descripcion'] = dto.descripcion;
  if (dto.perfilesPermitidos !== undefined) update['perfilesPermitidos'] = dto.perfilesPermitidos;
  if (dto.precio !== undefined) update['precio'] = dto.precio;
  if (dto.costoEstimado !== undefined) update['costoEstimado'] = dto.costoEstimado;
  if (dto.activo !== undefined) update['activo'] = dto.activo;
  if (dto.tier !== undefined) update['tier'] = dto.tier;
  if (dto.featured !== undefined) update['featured'] = dto.featured;
  if (dto.limites) {
    for (const [key, value] of Object.entries(dto.limites)) {
      if (value !== undefined) update[`limites.${key}`] = value;
    }
  }

  // Precios COP por periodo: un string fija ese periodo y `null` lo borra.
  const unset: Record<string, ''> = {};
  if (dto.precios) {
    for (const [periodo, valor] of Object.entries(dto.precios)) {
      if (valor === undefined) continue;
      if (valor === null) unset[`precios.${periodo}`] = '';
      else update[`precios.${periodo}`] = valor;
    }
  }

  const plan = await withFeaturedExclusive(id, dto.featured, (session) =>
    Plan.findByIdAndUpdate(
      id,
      { $set: update, ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}) },
      { new: true, runValidators: true, ...(session ? { session } : {}) },
    ).lean<IPlanDocument>(),
  );

  if (!plan) throw new AppError('Plan no encontrado.', 404);
  return mapPlanToResponse(plan);
}

/**
 * Elimina un plan del catálogo. Bloquea (409) si alguna empresa lo tiene asignado, para no dejar
 * `tenants.planId` colgando; en ese caso el superadmin debe reasignar esas empresas primero.
 */
export async function deletePlan(id: string): Promise<void> {
  const plan = await Plan.findById(id).lean<IPlanDocument>();
  if (!plan) throw new AppError('Plan no encontrado.', 404);

  const enUso = await Tenant.countDocuments({ planId: id });
  if (enUso > 0) {
    throw new AppError(
      `No se puede eliminar: ${enUso} empresa(s) tienen este plan asignado. Reasígnalas primero.`,
      409,
    );
  }

  await Plan.findByIdAndDelete(id);
}

/** Límites del plan asignado a un tenant. `null` si no tiene plan o el plan está inactivo. */
export async function getPlanLimits(
  planId: string | Types.ObjectId | null | undefined,
): Promise<IPlanLimites | null> {
  if (!planId) return null;
  const plan = await Plan.findById(planId).lean<IPlanDocument>();
  if (!plan || !plan.activo) return null;
  return plan.limites;
}
