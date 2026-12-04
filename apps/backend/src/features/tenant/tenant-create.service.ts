import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Tenant } from './tenant.model.js';
import { UserModel } from '../users/user.model.js';
import { createScoped } from '../../repositories/base.repository.js';
import { seedSemaforoTags } from '../../seed/seed-semaforo-tags.js';
import { seedContactOptions } from '../../seed/seed-contact-options.js';
import { seedEstados } from '../../seed/seed-estados.js';
import { seedSemaforos } from '../../seed/seed-semaforos.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { seedPresetDocuments } from '../kb/kb.service.js';
import { getTenantById } from './tenant.service.js';
import type { CreateTenantDTO, ITenantResponse } from './tenant.types.js';

/**
 * Creates a company WITHOUT a plan (HU-SAAS-06, ADR 0025): it is born in `prueba`, with no
 * subscription, and its principal user is created in the SAME transaction, so there is never a
 * company nobody can log into. The principal is the one who enters to pay the plan. The manual
 * activation stays at `PATCH /:id/plan`. No seat quotas here: a company without a plan has none.
 */
export async function createTenant(
  dto: CreateTenantDTO,
  actorId: string,
): Promise<ITenantResponse> {
  const existing = await Tenant.findOne({ slug: dto.slug }).lean();
  if (existing) {
    throw new AppError('El slug ya está en uso.', 409);
  }

  let createdTenantId: string | null = null;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // No `planId`: the plan only lands when it is paid or activated by hand.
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

      const passwordHash = await bcrypt.hash(dto.adminUser.password, 10);
      // AUTH-04: the initial user is born Administrador, through the scoped repository.
      try {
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
      } catch (err) {
        // Email already used by another user: abort the transaction (no tenant, no user) with a 409.
        if ((err as { code?: number } | null)?.code === 11000) {
          throw new AppError('El email ya está en uso.', 409);
        }
        throw err;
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
  logger.info('tenant: created', { tenantId, actorId });
  return created;
}
