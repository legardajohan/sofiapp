import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Tenant } from './tenant.model.js';
import { UserModel } from '../users/user.model.js';
import { createScoped } from '../../repositories/base.repository.js';
import { assertWithinQuota } from '../usage/usage.service.js';
import { seedSemaforoTags } from '../../seed/seed-semaforo-tags.js';
import { seedContactOptions } from '../../seed/seed-contact-options.js';
import { seedEstados } from '../../seed/seed-estados.js';
import { seedSemaforos } from '../../seed/seed-semaforos.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { seedPresetDocuments } from '../kb/kb.service.js';
import { applyManualActivation } from '../billing/subscription.service.js';
import type { IActivationResult } from '../billing/billing.types.js';
import { buildPlanAssignment, getTenantById } from './tenant.service.js';
import type { CreateTenantDTO, IPlanAssignment, ICreateTenantResponse } from './tenant.types.js';

/**
 * Creates a company. With `dto.plan` creating = activating (HU-SAAS-05 D6): the subscription is
 * written with the same core as the manual activation, in the SAME transaction, so a tenant never
 * gets a plan without a subscription. The initial user is created AFTER the activation so the quotas
 * (`assertWithinQuota`) see the plan. Lives apart from `tenant.service.ts` because it imports the
 * subscription service, which already imports `tenant.service` (no import cycle).
 */
export async function createTenant(
  dto: CreateTenantDTO,
  actorId: string,
): Promise<ICreateTenantResponse> {
  const existing = await Tenant.findOne({ slug: dto.slug }).lean();
  if (existing) {
    throw new AppError('El slug ya está en uso.', 409);
  }

  // Outside the transaction: it reads the TRM and settings.
  const assignment: IPlanAssignment | null = dto.plan
    ? await buildPlanAssignment(dto.plan.planId, { requireActive: true })
    : null;
  const now = new Date();

  let createdTenantId: string | null = null;
  let activation: IActivationResult | null = null;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      activation = null;
      // No `planId` here: the plan only lands through the activation core below.
      const [tenant] = await Tenant.create(
        [
          {
            nombre: dto.nombre,
            slug: dto.slug,
            nit: dto.nit,
            contacto: dto.contacto,
            estado: 'prueba',
          },
        ],
        { session },
      );
      if (!tenant) throw new AppError('Error al crear la empresa.', 500);
      const tenantId = tenant._id.toString();

      if (dto.plan && assignment) {
        activation = await applyManualActivation(
          tenantId,
          {
            planId: dto.plan.planId,
            period: dto.plan.period,
            actorId,
            assignment,
            now,
          },
          session,
        );
      }

      if (dto.adminUser) {
        // Seat quotas: the initial admin occupies a seat. No-ops while the company has no plan.
        // `session` is required: the new tenant and its plan are not committed outside this
        // transaction yet.
        await assertWithinQuota(tenantId, 'usuarios', session);
        await assertWithinQuota(tenantId, 'administradores', session);
        const passwordHash = await bcrypt.hash(dto.adminUser.password, 10);
        // AUTH-04: the initial user is born Administrador, through the scoped repository.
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
            // AUTH-05: the user the superadmin creates is the company's principal.
            esPrincipal: true,
          },
          { session },
        );
      }

      createdTenantId = tenantId;
    });
  } finally {
    await session.endSession();
  }

  if (!createdTenantId) throw new AppError('Error al crear la empresa.', 500);
  const tenantId: string = createdTenantId;

  // Seeds never take the creation down: the tenant already exists; startup backfills fix failures.
  try {
    await seedPresetDocuments(tenantId);
  } catch (err) {
    logger.error('seedPresetDocuments falló tras crear el tenant', {
      tenantId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
  await seedSemaforoTags(tenantId); // HU-OMNI-04
  await seedContactOptions(tenantId); // HU-CRM-02
  await seedEstados(tenantId); // HU-CRM-03
  await seedSemaforos(tenantId); // HU-CRM-04

  const created = await getTenantById(tenantId);
  const finalActivation = activation as IActivationResult | null;
  logger.info('tenant: created', { tenantId, withPlan: finalActivation !== null, actorId });
  return { ...created, subscription: finalActivation?.subscription ?? null };
}
