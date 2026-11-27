import { Decimal } from 'decimal.js';
import { MESES_POR_PERIODO_COBRO, PERIODOS_COBRO } from '@sofiapp/shared';
import { Plan } from '../plan/plan.model.js';
import type { IPlan } from '../plan/plan.types.js';
import { desglosarIva, redondearComercial } from '../../services/pricing/money.util.js';
import { aPlanCatalogo } from './billing.mappers.js';
import type { IPlanCatalogo } from './billing.types.js';

type PlanLean = IPlan & { _id: { toString(): string } };

/**
 * Planes pagables (activos y con al menos un precio). `Plan` es catálogo GLOBAL (sin `tenantId`),
 * así que no lleva scope. El desglose lo calcula el backend; el frontend solo formatea (ADR 0005 §3).
 */
export async function listarPlanesPagables(): Promise<IPlanCatalogo[]> {
  const planes = await Plan.find({ activo: true })
    .select('nombre descripcion limites precios precio')
    .sort({ precio: 1 })
    .lean<PlanLean[]>()
    .exec();

  const out: IPlanCatalogo[] = [];
  for (const plan of planes) {
    const precios: IPlanCatalogo['precios'] = {};
    for (const periodo of PERIODOS_COBRO) {
      const raw = plan.precios?.[periodo];
      if (raw === undefined || raw === null) continue;
      const total = new Decimal(raw.toString());
      if (total.lte(0)) continue;
      const totalCop = total.toFixed(2);
      const { baseCop, ivaCop } = desglosarIva(totalCop);
      precios[periodo] = {
        totalCop,
        baseCop,
        ivaCop,
        equivalenteMensualCop: redondearComercial(
          total.div(MESES_POR_PERIODO_COBRO[periodo]),
        ).toFixed(2),
      };
    }
    if (Object.keys(precios).length === 0) continue;
    out.push(aPlanCatalogo(plan, precios));
  }
  return out;
}
