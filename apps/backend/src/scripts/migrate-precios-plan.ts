/**
 * Migración HU-BILL-01: `Plan.periodicidad` (única) → `Plan.precios` (COP por periodo).
 *
 * Para cada plan que aún trae `periodicidad`:
 *   - si `precios` está vacío y hay `fotografiaFinanciera.precioFinalCop`, lo copia a
 *     `precios[periodicidad ?? 'mensual']`;
 *   - siempre elimina `periodicidad`.
 * Un plan sin fotografía queda sin precios y se reporta en `sinPrecio` (el superadmin lo fija a mano).
 *
 * Idempotente: el filtro `{ periodicidad: { $exists: true } }` no encuentra nada tras la primera
 * corrida. `--dry-run` no escribe.
 *
 * Uso:
 *   pnpm --filter @sofiapp/api migrate:precios-plan -- --dry-run
 *   pnpm --filter @sofiapp/api migrate:precios-plan
 *
 * `plans` es un catálogo GLOBAL (sin tenant): no es una excepción al aislamiento. Se usa la
 * colección cruda porque `periodicidad` ya no está en el schema y Mongoose la descartaría.
 */
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { PERIODOS_COBRO, type PeriodoCobro } from '@sofiapp/shared';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { Plan } from '../features/plan/plan.model.js';

interface PlanLegacy {
  _id: mongoose.Types.ObjectId;
  nombre: string;
  periodicidad?: string;
  precios?: Record<string, unknown>;
  fotografiaFinanciera?: { precioFinalCop?: string };
}

export interface ResultadoMigracionPrecios {
  migrados: number;
  sinPrecio: string[];
}

function esPeriodo(v: string | undefined): v is PeriodoCobro {
  return (PERIODOS_COBRO as readonly string[]).includes(v ?? '');
}

export async function migrarPreciosPlan(dryRun = false): Promise<ResultadoMigracionPrecios> {
  const pendientes = await Plan.collection
    .find<PlanLegacy>({ periodicidad: { $exists: true } })
    .toArray();

  let migrados = 0;
  const sinPrecio: string[] = [];

  for (const plan of pendientes) {
    const periodo: PeriodoCobro = esPeriodo(plan.periodicidad) ? plan.periodicidad : 'mensual';
    const vacio = !plan.precios || Object.keys(plan.precios).length === 0;
    const precioFinal = plan.fotografiaFinanciera?.precioFinalCop;

    const set: Record<string, unknown> = {};
    if (vacio) {
      if (precioFinal) set[`precios.${periodo}`] = mongoose.Types.Decimal128.fromString(precioFinal);
      else sinPrecio.push(plan.nombre);
    }

    migrados += 1;
    if (dryRun) continue;
    await Plan.collection.updateOne(
      { _id: plan._id },
      { ...(Object.keys(set).length > 0 ? { $set: set } : {}), $unset: { periodicidad: '' } },
    );
  }

  return { migrados, sinPrecio };
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    const r = await migrarPreciosPlan(dryRun);
    logger.info(dryRun ? 'Migración de precios (simulación).' : 'Migración de precios completada.', {
      planes: r.migrados,
    });
    if (r.sinPrecio.length > 0) {
      logger.warn('Planes sin fotografía financiera: quedan SIN precio, fíjalo a mano.', {
        planes: r.sinPrecio,
      });
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
