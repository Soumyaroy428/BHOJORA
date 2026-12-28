import type { Logger } from '../../config/logger';
import { COLLECTION_NAMES } from '../conventions';

export const PHASE02_MIGRATION_ID = 'phase02_business_model_cutover_v1' as const;

/**
 * Legacy collections retained strictly as read-only archival data until explicit owner approval.
 * This migration NEVER drops collections, deletes documents, or removes fields.
 */
export const LEGACY_ARCHIVAL_COLLECTIONS = [
  COLLECTION_NAMES.inspectors,
  COLLECTION_NAMES.inspectorAuthorizations,
  COLLECTION_NAMES.inspectionAssignments,
  COLLECTION_NAMES.inspections,
  COLLECTION_NAMES.checklistTemplates,
  COLLECTION_NAMES.checklistResults,
  COLLECTION_NAMES.inspectionEvidence,
  COLLECTION_NAMES.inspectionReviews,
  COLLECTION_NAMES.safetyScores,
  COLLECTION_NAMES.safetyEvents,
  COLLECTION_NAMES.correctiveActions,
  COLLECTION_NAMES.appeals,
  'pilotcohorts',
  'foundersignoffs',
] as const;

export interface MigrationCollectionHandle {
  countDocuments(filter?: Record<string, unknown>): Promise<number>;
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ): Promise<{ matchedCount: number; modifiedCount: number }>;
  updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: { upsert?: boolean },
  ): Promise<{ upsertedCount: number; matchedCount: number; modifiedCount: number }>;
}

export interface MigrationDatabaseHandle {
  collection(name: string): MigrationCollectionHandle;
}

export interface Phase02MigrationOptions {
  db: MigrationDatabaseHandle;
  logger: Logger;
  dryRun?: boolean;
  now?: Date;
}

export interface Phase02MigrationResult {
  migrationId: string;
  dryRun: boolean;
  executedAt: string;
  legacyCollectionCounts: Record<string, number>;
  totalLegacyDocuments: number;
  outletsNeedingCodDefault: number;
  outletsUpdated: number;
  policyMarkerUpserted: number;
  destructiveOperationsExecuted: 0;
}

export async function runPhase02BusinessModelMigration(
  options: Phase02MigrationOptions,
): Promise<Phase02MigrationResult> {
  const dryRun = options.dryRun ?? true;
  const now = options.now ?? new Date();
  const executedAt = now.toISOString();

  const legacyCollectionCounts: Record<string, number> = {};
  let totalLegacyDocuments = 0;

  for (const collectionName of LEGACY_ARCHIVAL_COLLECTIONS) {
    const count = await options.db.collection(collectionName).countDocuments({});
    legacyCollectionCounts[collectionName] = count;
    totalLegacyDocuments += count;
  }

  const missingCodFilter = { paymentMethodDefault: { $exists: false } };
  const outletsCollection = options.db.collection(COLLECTION_NAMES.restaurantOutlets);
  const outletsNeedingCodDefault = await outletsCollection.countDocuments(missingCodFilter);

  let outletsUpdated = 0;
  let policyMarkerUpserted = 0;

  if (!dryRun) {
    if (outletsNeedingCodDefault > 0) {
      const updateResult = await outletsCollection.updateMany(missingCodFilter, {
        $set: {
          paymentMethodDefault: 'COD',
          phase02MigratedAt: now,
        },
      });
      outletsUpdated = updateResult.modifiedCount;
    }

    const markerResult = await options.db.collection(COLLECTION_NAMES.policyVersions).updateOne(
      { policyId: PHASE02_MIGRATION_ID },
      {
        $setOnInsert: {
          policyId: PHASE02_MIGRATION_ID,
          platformModel: 'GANGASAGAR_MARKETPLACE',
          legacyTrustFeaturesRetired: true,
          codPrimary: true,
          onlinePaymentsEnabledByDefault: false,
          fssaiComplianceRetained: true,
          appliedAt: now,
          createdAt: now,
        },
      },
      { upsert: true },
    );
    policyMarkerUpserted = markerResult.upsertedCount;
  }

  const result: Phase02MigrationResult = {
    migrationId: PHASE02_MIGRATION_ID,
    dryRun,
    executedAt,
    legacyCollectionCounts,
    totalLegacyDocuments,
    outletsNeedingCodDefault,
    outletsUpdated,
    policyMarkerUpserted,
    destructiveOperationsExecuted: 0,
  };

  options.logger.info('database.migration.phase02.completed', {
    migrationId: result.migrationId,
    dryRun: result.dryRun,
    totalLegacyDocuments: result.totalLegacyDocuments,
    outletsNeedingCodDefault: result.outletsNeedingCodDefault,
    outletsUpdated: result.outletsUpdated,
    policyMarkerUpserted: result.policyMarkerUpserted,
  });

  return result;
}
