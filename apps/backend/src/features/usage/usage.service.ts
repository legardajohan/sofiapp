import type { ClientSession, Types } from 'mongoose';
import { USAGE_LIMIT_CODE } from '@sofiapp/shared/auth';
import { AppError } from '../../utils/AppError.js';
import {
  countScoped,
  findOneScoped,
  findOneAndUpdateScoped,
} from '../../repositories/base.repository.js';
import { UserModel } from '../users/user.model.js';
import { Cliente } from '../cliente/cliente.model.js';
import { filtroClientesReales } from '../cliente/cliente.filters.js';
import { Tenant } from '../tenant/tenant.model.js';
import { Plan } from '../plan/plan.model.js';
import { getPlanLimits } from '../plan/plan.service.js';
import { TenantUsage } from './usage.model.js';
import type { IPlanLimites, IPlanDocument } from '../plan/plan.types.js';
import type { ITenantDocument } from '../tenant/tenant.types.js';
import type {
  QuotaMetric,
  MonthlyQuotaMetric,
  IMetricUsage,
  IUsageResponse,
  ITenantUsageDocument,
} from './usage.types.js';

type TenantId = string | Types.ObjectId;

// Cuota `administradores` (AUTH-04, ADR 0017): solo los usuarios con rol de empresa Administrador.
// Coordinadores y asesores consumen `usuarios`, no `administradores`. El superadmin es global y no
// pertenece a ningún tenant, así que nunca cuenta.

/** Periodo actual en formato 'YYYY-MM' (UTC en el MVP). */
export function getCurrentPeriodo(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

async function resolveTenantWithLimits(
  tenantId: TenantId,
  session?: ClientSession,
): Promise<{ tenant: ITenantDocument | null; limites: IPlanLimites | null }> {
  const query = Tenant.findById(tenantId);
  if (session) query.session(session);
  const tenant = await query.lean<ITenantDocument>();
  const limites = tenant ? await getPlanLimits(tenant.planId ?? null) : null;
  return { tenant, limites };
}

async function readMonthlyCounter(
  tenantId: TenantId,
  metric: MonthlyQuotaMetric,
): Promise<number> {
  const doc = await findOneScoped(TenantUsage, tenantId, {
    periodo: getCurrentPeriodo(),
  }).lean<ITenantUsageDocument>();
  return doc ? (doc[metric] ?? 0) : 0;
}

/** Consumo actual de una métrica para un tenant. Totales vivos para usuarios/leads. */
export async function getMetricUsed(tenantId: TenantId, metric: QuotaMetric): Promise<number> {
  switch (metric) {
    case 'usuarios':
      return countScoped(UserModel, tenantId, { activo: true });
    case 'administradores':
      return countScoped(UserModel, tenantId, {
        activo: true,
        rol: 'admin',
        rolEmpresa: 'administrador',
      });
    case 'leads':
      // HU-IA-08: la conversación de prueba de un admin no consume la cuota de leads del plan.
      return countScoped(Cliente, tenantId, filtroClientesReales());
    case 'mensajesMes':
    case 'campanasMes':
      return readMonthlyCounter(tenantId, metric);
  }
}

/**
 * Lanza `AppError(429)` si el tenant ya alcanzó (o superó) el límite de su plan para la métrica.
 * Es no-op si el tenant no tiene plan asignado (o su plan está inactivo).
 *
 * `session` es obligatorio cuando el tenant se está creando en la misma transacción (p. ej.
 * `createTenant`): sin ella, la lectura de `Tenant.findById` no ve el documento aún no confirmado
 * y la cuota queda como no-op siempre.
 */
export async function assertWithinQuota(
  tenantId: TenantId,
  metric: QuotaMetric,
  session?: ClientSession,
): Promise<void> {
  const { limites } = await resolveTenantWithLimits(tenantId, session);
  if (!limites) return; // sin plan → sin límites
  const usado = await getMetricUsed(tenantId, metric);
  if (usado >= limites[metric]) {
    // MOB-08: the code lets the mobile app show a neutral text instead of this message, which
    // speaks about the plan (ADR 0027 D6). The web keeps showing the message.
    throw new AppError(`Límite del plan alcanzado para "${metric}".`, 429, { code: USAGE_LIMIT_CODE, metric });
  }
}

/** Incrementa (atómico) un contador mensual del periodo actual, creándolo si no existe. */
export async function incrementUsage(
  tenantId: TenantId,
  metric: MonthlyQuotaMetric,
  amount = 1,
): Promise<void> {
  await findOneAndUpdateScoped(
    TenantUsage,
    tenantId,
    { periodo: getCurrentPeriodo() },
    { $inc: { [metric]: amount } },
    { upsert: true, new: true },
  );
}

function buildMetric(usado: number, limite: number): IMetricUsage {
  const restante = Math.max(limite - usado, 0);
  const porcentaje = limite > 0 ? Math.round((usado / limite) * 100) : 0;
  return { usado, limite, restante, porcentaje };
}

/**
 * Uso de los puestos del plan (usuarios y administradores) para la pantalla Usuarios del propio
 * tenant (AUTH-05). `limite: null` = el tenant no tiene plan (o está inactivo): sin límite.
 */
export async function getSeatUsage(tenantId: TenantId): Promise<{
  usuarios: { usado: number; limite: number | null };
  administradores: { usado: number; limite: number | null };
}> {
  const { limites } = await resolveTenantWithLimits(tenantId);
  const [usuarios, administradores] = await Promise.all([
    getMetricUsed(tenantId, 'usuarios'),
    getMetricUsed(tenantId, 'administradores'),
  ]);
  return {
    usuarios: { usado: usuarios, limite: limites ? limites.usuarios : null },
    administradores: { usado: administradores, limite: limites ? (limites.administradores ?? null) : null },
  };
}

/** Consumo vs límite por métrica para el panel del superadmin. */
export async function getTenantUsage(tenantId: TenantId): Promise<IUsageResponse> {
  const { tenant, limites } = await resolveTenantWithLimits(tenantId);
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);

  const [usuarios, administradores, leads, mensajesMes, campanasMes] = await Promise.all([
    getMetricUsed(tenantId, 'usuarios'),
    getMetricUsed(tenantId, 'administradores'),
    getMetricUsed(tenantId, 'leads'),
    getMetricUsed(tenantId, 'mensajesMes'),
    getMetricUsed(tenantId, 'campanasMes'),
  ]);

  // Normaliza límites: rellena con 0 cualquier métrica ausente (p. ej. `administradores` en
  // planes creados antes de la ampliación v2), evitando NaN en el desglose.
  const l: IPlanLimites = {
    usuarios: 0,
    administradores: 0,
    mensajesMes: 0,
    leads: 0,
    campanasMes: 0,
    ...(limites ?? {}),
  };

  let plan: IUsageResponse['plan'] = null;
  if (tenant.planId) {
    const planDoc = await Plan.findById(tenant.planId).lean<IPlanDocument>();
    if (planDoc) plan = { _id: planDoc._id.toString(), nombre: planDoc.nombre };
  }

  return {
    tenantId: tenant._id.toString(),
    periodo: getCurrentPeriodo(),
    plan,
    metrics: {
      usuarios: buildMetric(usuarios, l.usuarios),
      administradores: buildMetric(administradores, l.administradores),
      mensajesMes: buildMetric(mensajesMes, l.mensajesMes),
      leads: buildMetric(leads, l.leads),
      campanasMes: buildMetric(campanasMes, l.campanasMes),
    },
  };
}
