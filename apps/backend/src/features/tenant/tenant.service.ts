import mongoose from 'mongoose';
import type { ClientSession } from 'mongoose';
import bcrypt from 'bcrypt';
import { Tenant } from './tenant.model.js';
import { UserModel } from '../users/user.model.js';
import { createScoped } from '../../repositories/base.repository.js';
import { Plan } from '../plan/plan.model.js';
import { assertWithinQuota } from '../usage/usage.service.js';
import { construirFotografiaFinanciera } from '../../services/pricing/plan-costing.service.js';
import { seedSemaforoTags } from '../../seed/seed-semaforo-tags.js';
import { seedContactOptions } from '../../seed/seed-contact-options.js';
import { seedEstados } from '../../seed/seed-estados.js';
import { seedSemaforos } from '../../seed/seed-semaforos.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { seedPresetDocuments } from '../kb/kb.service.js';
import type { IPlanDocument } from '../plan/plan.types.js';
import type {
  CreateTenantDTO,
  UpdateTenantDTO,
  UpdateTenantStatusDTO,
  UpdateReminderDTO,
  ITenantResponse,
  ITenantDocument,
  IReminderResponse,
  ListTenantsQuery,
  TenantsListResponse,
  INotasDeVozConfig,
  IAjustesTenantResponse,
  UpdateAjustesTenantDTO,
  IPlanAssignment,
  EstadoTenant,
} from './tenant.types.js';
import { NOTAS_DE_VOZ_DEFAULT, ZONA_HORARIA_DEFAULT } from './tenant.types.js';

/** Completa con los defaults lo que el tenant no configuró (HU-OMNI-07). */
export function resolverNotasDeVoz(
  config: Partial<INotasDeVozConfig> | undefined,
): INotasDeVozConfig {
  return {
    maxDuracionSegundos: config?.maxDuracionSegundos ?? NOTAS_DE_VOZ_DEFAULT.maxDuracionSegundos,
    maxBytes: config?.maxBytes ?? NOTAS_DE_VOZ_DEFAULT.maxBytes,
  };
}

export function mapTenantToResponse(doc: ITenantDocument): ITenantResponse {
  return {
    _id: doc._id.toString(),
    nombre: doc.nombre,
    slug: doc.slug,
    nit: doc.nit,
    contacto: doc.contacto,
    estado: doc.estado,
    planId: doc.planId?.toString(),
    fotografiaFinancieraContratada: doc.fotografiaFinancieraContratada,
    planContratadoVersion: doc.planContratadoVersion,
    fechaContratacion: doc.fechaContratacion
      ? new Date(doc.fechaContratacion).toISOString()
      : undefined,
    notasDeVoz: resolverNotasDeVoz(doc.notasDeVoz),
    createdAt: (doc as unknown as { createdAt: Date }).createdAt.toISOString(),
    updatedAt: (doc as unknown as { updatedAt: Date }).updatedAt.toISOString(),
  };
}

export async function listTenants(query: ListTenantsQuery): Promise<TenantsListResponse> {
  const { search, page, limit } = query;
  const filter = search
    ? { $or: [{ nombre: { $regex: search, $options: 'i' } }, { slug: { $regex: search, $options: 'i' } }] }
    : {};

  const [docs, total] = await Promise.all([
    Tenant.find(filter)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ITenantDocument[]>(),
    Tenant.countDocuments(filter),
  ]);

  return {
    data: docs.map(mapTenantToResponse),
    total,
    page,
    limit,
  };
}

export async function createTenant(dto: CreateTenantDTO): Promise<ITenantResponse> {
  const existing = await Tenant.findOne({ slug: dto.slug }).lean();
  if (existing) {
    throw new AppError('El slug ya está en uso.', 409);
  }

  let createdTenant: ITenantDocument | null = null;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const [tenant] = await Tenant.create(
        [
          {
            nombre: dto.nombre,
            slug: dto.slug,
            nit: dto.nit,
            contacto: dto.contacto,
            planId: dto.planId,
            estado: 'prueba',
          },
        ],
        { session }
      );

      if (!tenant) throw new AppError('Error al crear la empresa.', 500);

      if (dto.adminUser) {
        // Cuotas de puestos: el adminUser inicial (rol 'admin') ocupa un asiento y suma a 'usuarios'.
        // Ambos son no-op si la empresa aún no tiene plan asignado.
        // `session` es necesaria: el tenant recién creado aún no está confirmado fuera de esta
        // transacción, y sin ella la lectura de su plan no lo vería (quedaría como no-op siempre).
        await assertWithinQuota(tenant._id.toString(), 'usuarios', session);
        await assertWithinQuota(tenant._id.toString(), 'administradores', session);
        const passwordHash = await bcrypt.hash(dto.adminUser.password, 10);
        // AUTH-04: el usuario inicial nace Administrador, y por el repositorio scoped (con la
        // `session` de la transacción del alta).
        await createScoped(
          UserModel,
          tenant._id,
          {
            nombre: dto.adminUser.nombre,
            email: dto.adminUser.email,
            passwordHash,
            rol: 'admin',
            rolEmpresa: 'administrador',
            coordinadorId: null,
            activo: true,
            // AUTH-05: el usuario que crea el superadmin es el principal de la empresa.
            esPrincipal: true,
          },
          { session },
        );
      }

      createdTenant = tenant;
    });
  } finally {
    await session.endSession();
  }

  if (!createdTenant) throw new AppError('Error al crear la empresa.', 500);
  const tenant: ITenantDocument = createdTenant;

  // Siembra la KB con documentos base. Nunca debe tumbar la creación del tenant: el tenant ya
  // quedó creado; si el seeding falla, se registra y se sigue (se puede resembrar aparte).
  try {
    await seedPresetDocuments(tenant._id);
  } catch (err) {
    logger.error('seedPresetDocuments falló tras crear el tenant', {
      tenantId: tenant._id.toString(),
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Etiquetas de semaforización (HU-OMNI-04). Fuera de la transacción a propósito: no debe
  // impedir el alta de la empresa si falla, y `backfillSemaforoTags()` del arranque lo corrige.
  await seedSemaforoTags(tenant._id.toString());

  // Catálogos de interés / objeción / rol de la ficha del contacto (HU-CRM-02). Mismo criterio:
  // fuera de la transacción, y `backfillContactOptions()` del arranque lo corrige si falla.
  await seedContactOptions(tenant._id.toString());

  // Pipeline de leads (HU-CRM-03). Mismo criterio: fuera de la transacción, y `backfillEstados()`
  // del arranque lo corrige si falla.
  await seedEstados(tenant._id.toString());

  // Semaforizacion comercial de los leads (HU-CRM-04). Mismo criterio: fuera de la transaccion,
  // y `backfillSemaforos()` del arranque lo corrige si falla.
  await seedSemaforos(tenant._id.toString());

  return mapTenantToResponse(tenant);
}

export async function updateTenant(id: string, dto: UpdateTenantDTO): Promise<ITenantResponse> {
  // `notasDeVoz` se aplana a rutas con punto: con `$set: { notasDeVoz: { maxBytes } }` Mongo
  // reemplazaría el subdocumento entero y un PATCH parcial borraría la duración ya configurada.
  const { notasDeVoz, ...resto } = dto;
  const set: Record<string, unknown> = { ...resto };
  if (notasDeVoz?.maxDuracionSegundos !== undefined) {
    set['notasDeVoz.maxDuracionSegundos'] = notasDeVoz.maxDuracionSegundos;
  }
  if (notasDeVoz?.maxBytes !== undefined) set['notasDeVoz.maxBytes'] = notasDeVoz.maxBytes;

  const tenant = await Tenant.findByIdAndUpdate(
    id,
    { $set: set },
    { new: true, runValidators: true }
  ).lean<ITenantDocument>();

  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return mapTenantToResponse(tenant);
}

export async function updateTenantStatus(
  id: string,
  dto: UpdateTenantStatusDTO
): Promise<ITenantResponse> {
  const tenant = await Tenant.findById(id).lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);

  if (tenant.estado === dto.estado) {
    throw new AppError('La empresa ya tiene ese estado.', 409);
  }

  const updated = await Tenant.findByIdAndUpdate(
    id,
    { $set: { estado: dto.estado } },
    { new: true }
  ).lean<ITenantDocument>();

  if (!updated) throw new AppError('Error al actualizar el estado.', 500);
  return mapTenantToResponse(updated);
}

/**
 * Reads (no writes): plan + financial snapshot (HU-SAAS-02). Run it OUTSIDE transactions: the TRM and
 * settings reads must not run inside one. With `requireActive: false` (a payment) an inactive plan is
 * assigned anyway, because it was charged while active; `planVersion` (the payment's) wins over the plan's.
 */
export async function buildPlanAssignment(
  planId: string,
  options: { requireActive: boolean; planVersion?: number },
): Promise<IPlanAssignment> {
  const plan = await Plan.findById(planId).lean<IPlanDocument>();
  if (options.requireActive && (!plan || !plan.activo)) {
    throw new AppError('Plan no disponible.', 409);
  }
  const planVersion = options.planVersion ?? plan?.numeroVersion ?? 1;
  if (!plan) return { planId, planVersion, fotografiaFinancieraContratada: null };

  // Freezes the contracted price with the current TRM (no retroactivity, CA-24). Best-effort: with
  // no TRM yet the plan is assigned without a snapshot.
  const fotografiaFinancieraContratada = await construirFotografiaFinanciera({
    administradores: plan.limites.administradores,
    precioUsd: plan.precio,
  });
  return { planId, planVersion, fotografiaFinancieraContratada };
}

/**
 * Writes Tenant.planId, planContratadoVersion, fechaContratacion and the snapshot (if any). `Tenant`
 * carries no `tenantId` (the document IS the tenant): `tenantId` is its `_id`, from the superadmin
 * route or resolved by payment reference (ADR 0022). Same pattern as `getReminderConfig`.
 */
export async function writePlanAssignment(
  tenantId: string,
  assignment: IPlanAssignment,
  options: { session?: ClientSession } = {},
): Promise<void> {
  const set: Record<string, unknown> = {
    planId: assignment.planId,
    planContratadoVersion: assignment.planVersion,
    fechaContratacion: new Date(),
  };
  if (assignment.fotografiaFinancieraContratada) {
    set['fotografiaFinancieraContratada'] = assignment.fotografiaFinancieraContratada;
  }
  const updated = await Tenant.findByIdAndUpdate(
    tenantId,
    { $set: set },
    { new: true, ...(options.session ? { session: options.session } : {}) },
  ).lean<ITenantDocument>();
  if (!updated) throw new AppError('Empresa no encontrada.', 404);
}

/** Status of the tenant (D5: pendingReactivation). Same `_id` pattern as `getReminderConfig`. */
export async function getTenantStatus(
  tenantId: string,
  options: { session?: ClientSession } = {},
): Promise<EstadoTenant> {
  const tenant = await Tenant.findById(tenantId)
    .select('estado')
    .session(options.session ?? null)
    .lean<{ estado: EstadoTenant }>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return tenant.estado;
}

/** D5: 'prueba' -> 'activo' with a conditional write; never touches 'activo' or 'suspendido'. */
export async function promoteTrialTenant(
  tenantId: string,
  options: { session?: ClientSession } = {},
): Promise<EstadoTenant> {
  const promoted = await Tenant.findOneAndUpdate(
    { _id: tenantId, estado: 'prueba' },
    { $set: { estado: 'activo' } },
    { new: true, ...(options.session ? { session: options.session } : {}) },
  ).lean<ITenantDocument>();
  if (promoted) return promoted.estado;
  return getTenantStatus(tenantId, options);
}

export async function getTenantById(id: string): Promise<ITenantResponse> {
  const tenant = await Tenant.findById(id).lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return mapTenantToResponse(tenant);
}

/** Assigns an existing, active plan to a company without touching the subscription. HU-SAAS-02. */
export async function assignPlanToTenant(id: string, planId: string): Promise<ITenantResponse> {
  const assignment = await buildPlanAssignment(planId, { requireActive: true });
  await writePlanAssignment(id, assignment);
  return getTenantById(id);
}

function mapReminderToResponse(tenant: ITenantDocument): IReminderResponse {
  const recordatorio = tenant.recordatorio;
  return {
    activo: recordatorio?.activo ?? false,
    antelacionMinutos: recordatorio?.antelacionMinutos ?? 120,
    texto: recordatorio?.texto ?? '',
    templateId: recordatorio?.templateId ? recordatorio.templateId.toString() : null,
  };
}

/**
 * Lee y escribe el recordatorio de inactividad del **propio** tenant (HU-FLOW-02). `Tenant` no
 * lleva `tenantId` — el documento ES el tenant — así que `tenantId` aquí es directamente su
 * `_id`, resuelto siempre por el caller desde `req.user!.tenantId` (nunca de params): es la misma
 * garantía que el resto del proyecto expresa con `*Scoped`, adaptada a que este modelo no tiene
 * ese campo.
 */
export async function getReminderConfig(tenantId: string): Promise<IReminderResponse> {
  const tenant = await Tenant.findById(tenantId).lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return mapReminderToResponse(tenant);
}

export async function updateReminderConfig(
  tenantId: string,
  dto: UpdateReminderDTO,
): Promise<IReminderResponse> {
  // Regla de coherencia (no expresable solo en Zod): no se puede dejar el recordatorio activo sin
  // un texto que enviar.
  if (dto.activo && !dto.texto.trim()) {
    throw new AppError('El recordatorio necesita un texto para poder activarse.', 422);
  }

  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    {
      $set: {
        recordatorio: {
          activo: dto.activo,
          antelacionMinutos: dto.antelacionMinutos,
          texto: dto.texto,
          templateId: dto.templateId,
        },
      },
    },
    { new: true, runValidators: true },
  ).lean<ITenantDocument>();

  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return mapReminderToResponse(tenant);
}

/**
 * Nombre de la **propia** empresa para encabezados de reportes (HU-PDF-01). Mismo contrato que
 * `getReminderConfig`: el `tenantId` lo resuelve siempre el caller desde el token.
 */
export async function getNombreEmpresa(tenantId: string): Promise<string> {
  const tenant = await Tenant.findById(tenantId).select('nombre').lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return tenant.nombre;
}

/**
 * Zona horaria del **propio** tenant (HU-MARK-07). Mismo contrato que `getReminderConfig`: `Tenant`
 * no lleva `tenantId` porque el documento ES el tenant, y el `tenantId` lo resuelve siempre el
 * caller desde el token. Un tenant anterior al campo devuelve el default.
 */
export async function getZonaHorariaTenant(tenantId: string): Promise<string> {
  const tenant = await Tenant.findById(tenantId).select('zonaHoraria').lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return tenant.zonaHoraria || ZONA_HORARIA_DEFAULT;
}

export async function getAjustesTenant(tenantId: string): Promise<IAjustesTenantResponse> {
  return { zonaHoraria: await getZonaHorariaTenant(tenantId) };
}

export async function updateAjustesTenant(
  tenantId: string,
  dto: UpdateAjustesTenantDTO,
): Promise<IAjustesTenantResponse> {
  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    { $set: { zonaHoraria: dto.zonaHoraria } },
    { new: true, runValidators: true },
  )
    .select('zonaHoraria')
    .lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return { zonaHoraria: tenant.zonaHoraria || ZONA_HORARIA_DEFAULT };
}

/**
 * Límite de notas de voz del **propio** tenant (HU-OMNI-07), ya resuelto con los defaults. Mismo
 * contrato que `getReminderConfig`: el `tenantId` lo resuelve siempre el caller desde el token.
 */
export async function getNotasDeVozConfig(tenantId: string): Promise<INotasDeVozConfig> {
  const tenant = await Tenant.findById(tenantId).select('notasDeVoz').lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return resolverNotasDeVoz(tenant.notasDeVoz);
}

/**
 * Elimina una empresa y, en cascada, TODOS sus datos tenant-scoped (usuarios, uso, clientes,
 * etiquetas, conversaciones, mensajes, integraciones, logs de IA…). Operación de superadmin
 * cross-tenant (excepción documentada); el `tenantId` de la cascada es el de la empresa objetivo,
 * nunca del token de un usuario de tenant. Todo dentro de una transacción para no dejar huérfanos.
 */
export async function deleteTenant(id: string): Promise<void> {
  const tenant = await Tenant.findById(id);
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Recorre los modelos registrados: los que tienen `tenantId` son tenant-scoped y se borran
      // filtrando por la empresa objetivo (a prueba de futuro: cubre modelos nuevos).
      for (const modelName of mongoose.modelNames()) {
        if (modelName === 'Tenant') continue;
        const Model = mongoose.model(modelName);
        if (Model.schema.path('tenantId')) {
          await Model.deleteMany({ tenantId: tenant._id }, { session });
        }
      }
      await Tenant.deleteOne({ _id: tenant._id }, { session });
    });
  } finally {
    await session.endSession();
  }
}
