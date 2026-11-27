import { Plan } from '../plan/plan.model.js';
import { obtenerSuscripcion } from './subscription.service.js';
import type { ISuscripcionTenantResponse } from './billing.types.js';

/** Suscripción del tenant (lectura perezosa: `sin_plan` si no hay documento) + nombre del plan. */
export async function obtenerSuscripcionTenant(
  tenantId: string,
): Promise<ISuscripcionTenantResponse> {
  const suscripcion = await obtenerSuscripcion(tenantId);
  if (!suscripcion.planId) return { ...suscripcion, planNombre: null };
  const plan = await Plan.findById(suscripcion.planId)
    .select('nombre')
    .lean<{ nombre: string }>()
    .exec();
  return { ...suscripcion, planNombre: plan?.nombre ?? null };
}
