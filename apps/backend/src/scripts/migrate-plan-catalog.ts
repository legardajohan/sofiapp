/**
 * Migration HU-SAAS-04 (ADR 0024): moves the plan catalog to tiers.
 *
 *  - renames the legacy "Pro" (no `tier`) to "Pro (anterior)" with tier 3;
 *  - gives tier 1 to "Básico" and 2 to "Estándar" only if they have none (never overwrites);
 *  - creates Starter (1), Pro (2) and Enterprise (3), inactive and without prices, if missing;
 *  - marks the new Pro as featured only if no plan is featured;
 *  - reports plans still without a tier (it never invents one).
 *
 * Idempotent: the second run reports no changes. `--dry-run` computes the same report and writes
 * nothing. Aborts without writing if "Pro (anterior)" and a tier-less "Pro" coexist.
 *
 * Usage:
 *   pnpm --filter @sofiapp/api migrate:plan-catalog -- --dry-run
 *   pnpm --filter @sofiapp/api migrate:plan-catalog
 *
 * `plans` is a GLOBAL catalog (no tenant): not an exception to tenant isolation. Raw collection
 * access is used because the migration reads documents that may predate the schema.
 */
import { pathToFileURL } from 'node:url';
import mongoose, { type ClientSession } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { Plan } from '../features/plan/plan.model.js';
import { NEW_PLAN_CATALOG } from '../seed/plan-catalog.data.js';

export interface PlanCatalogMigrationReport {
  renamedLegacyPro: boolean;
  tiersAssigned: Array<{ name: string; tier: number }>;
  created: string[];
  /** Plan marked featured in this run. */
  featured: string | null;
  /** Legacy plans still without tier (not invented). */
  withoutTier: string[];
}

interface PlanRow {
  _id: mongoose.Types.ObjectId;
  nombre: string;
  tier?: number;
  featured?: boolean;
}

interface MigrationPlan {
  report: PlanCatalogMigrationReport;
  apply: (session: ClientSession) => Promise<void>;
}

const LEGACY_PRO = 'Pro';
const LEGACY_PRO_RENAMED = 'Pro (anterior)';
const LEGACY_PRO_TIER = 3;
const LEGACY_TIERS: ReadonlyArray<{ name: string; tier: number }> = [
  { name: 'Básico', tier: 1 },
  { name: 'Estándar', tier: 2 },
];

/** Read-only pass: builds the report and the writes to run. Throws on name collision. */
async function buildMigrationPlan(): Promise<MigrationPlan> {
  const rows = await Plan.collection.find<PlanRow>({}).toArray();
  const byName = new Map(rows.map((r) => [r.nombre, r]));
  const legacyPro = rows.find((r) => r.nombre === LEGACY_PRO && r.tier === undefined);

  if (legacyPro && byName.has(LEGACY_PRO_RENAMED)) {
    throw new Error(
      `Collision: "${LEGACY_PRO_RENAMED}" already exists next to a "${LEGACY_PRO}" without tier. Nothing was written.`,
    );
  }

  const report: PlanCatalogMigrationReport = {
    renamedLegacyPro: legacyPro !== undefined,
    tiersAssigned: [],
    created: [],
    featured: null,
    withoutTier: [],
  };
  const tierUpdates: Array<{ id: mongoose.Types.ObjectId; set: Record<string, unknown> }> = [];
  const assignedIds = new Set<string>();

  if (legacyPro) {
    report.tiersAssigned.push({ name: LEGACY_PRO_RENAMED, tier: LEGACY_PRO_TIER });
    tierUpdates.push({ id: legacyPro._id, set: { nombre: LEGACY_PRO_RENAMED, tier: LEGACY_PRO_TIER } });
    assignedIds.add(legacyPro._id.toString());
  }
  for (const { name, tier } of LEGACY_TIERS) {
    const row = byName.get(name);
    if (!row || row.tier !== undefined) continue;
    report.tiersAssigned.push({ name, tier });
    tierUpdates.push({ id: row._id, set: { tier } });
    assignedIds.add(row._id.toString());
  }

  // After the rename, the "Pro" name is free for the new catalog entry.
  const takenNames = new Set(rows.map((r) => r.nombre));
  if (legacyPro) takenNames.delete(LEGACY_PRO);
  const toCreate = NEW_PLAN_CATALOG.filter((entry) => !takenNames.has(entry.nombre));
  report.created = toCreate.map((e) => e.nombre);

  // Feature the new Pro only if nobody is featured (never overrides the superadmin's choice).
  const nobodyFeatured = !rows.some((r) => r.featured === true);
  const featuredEntry = NEW_PLAN_CATALOG.find((e) => e.featured);
  let featureExisting: PlanRow | undefined;
  if (nobodyFeatured && featuredEntry) {
    const existing = legacyPro ? undefined : byName.get(featuredEntry.nombre);
    if (existing?.tier === featuredEntry.tier) featureExisting = existing;
    if (featureExisting || report.created.includes(featuredEntry.nombre)) {
      report.featured = featuredEntry.nombre;
    }
  }

  report.withoutTier = rows
    .filter((r) => r.tier === undefined && !assignedIds.has(r._id.toString()))
    .map((r) => r.nombre)
    .sort();

  const apply = async (session: ClientSession): Promise<void> => {
    for (const { id, set } of tierUpdates) {
      await Plan.collection.updateOne({ _id: id }, { $set: set }, { session });
    }
    if (toCreate.length > 0) {
      const now = new Date();
      await Plan.collection.insertMany(
        toCreate.map((entry) => ({
          ...entry,
          featured: report.featured === entry.nombre,
          numeroVersion: 1,
          createdAt: now,
          updatedAt: now,
        })),
        { session },
      );
    }
    if (featureExisting) {
      await Plan.collection.updateOne({ _id: featureExisting._id }, { $set: { featured: true } }, { session });
    }
  };

  return { report, apply };
}

export async function migratePlanCatalog(opts: { dryRun: boolean }): Promise<PlanCatalogMigrationReport> {
  if (opts.dryRun) return (await buildMigrationPlan()).report;

  // Ensure the partial unique index exists where autoIndex did not run (not syncIndexes: it drops).
  await Plan.createIndexes();
  const session = await mongoose.startSession();
  try {
    let report: PlanCatalogMigrationReport | undefined;
    await session.withTransaction(async () => {
      // Reads and writes are rebuilt on every attempt, so a transaction retry starts clean.
      const plan = await buildMigrationPlan();
      await plan.apply(session);
      report = plan.report;
    });
    return report as PlanCatalogMigrationReport;
  } finally {
    await session.endSession();
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    const r = await migratePlanCatalog({ dryRun });
    logger.info(dryRun ? 'Plan catalog migration (dry run).' : 'Plan catalog migration completed.', {
      renamedLegacyPro: r.renamedLegacyPro,
      tiersAssigned: r.tiersAssigned,
      created: r.created,
      featured: r.featured,
    });
    if (r.withoutTier.length > 0) {
      logger.warn('Plans still without tier: assign one from the superadmin UI.', { plans: r.withoutTier });
    }
  } catch (err) {
    logger.error('Plan catalog migration aborted.', { error: (err as { message?: string }).message });
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
