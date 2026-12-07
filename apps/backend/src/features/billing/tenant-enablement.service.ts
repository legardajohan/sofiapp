import { Tenant } from '../tenant/tenant.model.js';
import { Subscription } from './subscription.model.js';
import { findOneScoped } from '../../repositories/base.repository.js';
import { isSubscriptionCurrent } from './billing-plan-rules.js';
import type { EstadoSuscripcion } from '@sofiapp/shared';

/**
 * ADR 0025 §2: a tenant is enabled when it exists, is not `suspendido` and its subscription is
 * current (`isSubscriptionCurrent`). Evaluated against the DB on every call (no token data, no cache).
 * Fails closed: a missing tenant or subscription is NOT enabled, and a DB error propagates.
 */
export async function isTenantEnabled(tenantId: string, now: Date = new Date()): Promise<boolean> {
  const [tenant, subscription] = await Promise.all([
    // Tenant root document, read by its own `_id` (taken from the token or the job):
    // not a cross-tenant query (docs/multi-tenancy.md §5.4).
    Tenant.findById(tenantId).select('estado').lean<{ estado: string }>().exec(),
    findOneScoped(Subscription, tenantId)
      .select('estado vigenciaHasta')
      .lean<{ estado: EstadoSuscripcion; vigenciaHasta: Date | null }>()
      .exec(),
  ]);
  if (!tenant || tenant.estado === 'suspendido' || !subscription) return false;
  return isSubscriptionCurrent(subscription, now);
}
