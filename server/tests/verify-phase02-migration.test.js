/**
 * Phase 02 — CP-02.12 Safe Non-Destructive Migration Script Verification Suite
 */

const assert = require('node:assert/strict');
const { createLogger } = require('../dist/config/logger.js');
const {
  LEGACY_ARCHIVAL_COLLECTIONS,
  PHASE02_MIGRATION_ID,
  runPhase02BusinessModelMigration,
} = require('../dist/database/migrations/phase02-business-model.js');

function createFakeDb(initialData = {}) {
  const collections = new Map();
  const forbiddenOps = [];

  for (const [name, docs] of Object.entries(initialData)) {
    collections.set(
      name,
      docs.map((doc) => ({ ...doc })),
    );
  }

  function getDocs(name) {
    if (!collections.has(name)) {
      collections.set(name, []);
    }
    return collections.get(name);
  }

  function matches(doc, filter) {
    if (!filter || Object.keys(filter).length === 0) return true;
    for (const [key, value] of Object.entries(filter)) {
      if (value && typeof value === 'object' && '$exists' in value) {
        const exists = Object.prototype.hasOwnProperty.call(doc, key) && doc[key] !== undefined;
        if (exists !== value.$exists) return false;
      } else if (doc[key] !== value) {
        return false;
      }
    }
    return true;
  }

  return {
    collections,
    forbiddenOps,
    collection(name) {
      return {
        async countDocuments(filter = {}) {
          return getDocs(name).filter((d) => matches(d, filter)).length;
        },
        async updateMany(filter, update) {
          assert.ok(!('$unset' in update), 'Migration must never use $unset');
          const docs = getDocs(name);
          let matchedCount = 0;
          let modifiedCount = 0;
          for (const doc of docs) {
            if (matches(doc, filter)) {
              matchedCount += 1;
              if (update.$set) {
                Object.assign(doc, update.$set);
                modifiedCount += 1;
              }
            }
          }
          return { matchedCount, modifiedCount };
        },
        async updateOne(filter, update, options = {}) {
          assert.ok(!('$unset' in update), 'Migration must never use $unset');
          const docs = getDocs(name);
          const existing = docs.find((d) => matches(d, filter));
          if (existing) {
            return { upsertedCount: 0, matchedCount: 1, modifiedCount: 0 };
          }
          if (options.upsert) {
            docs.push({ ...(update.$setOnInsert ?? {}) });
            return { upsertedCount: 1, matchedCount: 0, modifiedCount: 0 };
          }
          return { upsertedCount: 0, matchedCount: 0, modifiedCount: 0 };
        },
        async drop() {
          forbiddenOps.push(`drop:${name}`);
          throw new Error('drop() is forbidden');
        },
        async deleteOne() {
          forbiddenOps.push(`deleteOne:${name}`);
          throw new Error('deleteOne() is forbidden');
        },
        async deleteMany() {
          forbiddenOps.push(`deleteMany:${name}`);
          throw new Error('deleteMany() is forbidden');
        },
      };
    },
  };
}

async function main() {
  console.log('--- Starting Phase 02 Safe Migration Verification Suite (CP-02.12) ---');
  const logger = createLogger({
    level: 'error',
    service: 'test-phase02-migration',
    environment: 'test',
  });

  const db = createFakeDb({
    inspections: [
      { id: 'insp_1', score: 92 },
      { id: 'insp_2', score: 88 },
    ],
    safety_scores: [{ outletId: 'out_1', score: 92 }],
    restaurant_outlets: [
      { outletId: 'out_1', fssaiNumber: '12821008000491', publishedSafetyScore: 92 },
      { outletId: 'out_2', fssaiNumber: '12821008000492', paymentMethodDefault: 'COD' },
    ],
  });

  // 1. Default dry-run performs zero writes and counts legacy records accurately
  const dryRunResult = await runPhase02BusinessModelMigration({ db, logger });
  assert.equal(dryRunResult.dryRun, true);
  assert.equal(dryRunResult.totalLegacyDocuments, 3);
  assert.equal(dryRunResult.legacyCollectionCounts.inspections, 2);
  assert.equal(dryRunResult.legacyCollectionCounts.safety_scores, 1);
  assert.equal(dryRunResult.outletsNeedingCodDefault, 1);
  assert.equal(dryRunResult.outletsUpdated, 0);
  assert.equal(dryRunResult.policyMarkerUpserted, 0);
  assert.equal(dryRunResult.destructiveOperationsExecuted, 0);
  assert.equal(db.collections.get('policy_versions') ?? undefined, undefined);
  assert.equal(db.collections.get('restaurant_outlets')[0].paymentMethodDefault, undefined);

  // 2. Apply mode performs additive updates without deleting legacy data
  const apply1 = await runPhase02BusinessModelMigration({ db, logger, dryRun: false });
  assert.equal(apply1.dryRun, false);
  assert.equal(apply1.outletsUpdated, 1);
  assert.equal(apply1.policyMarkerUpserted, 1);
  assert.equal(db.collections.get('inspections').length, 2);
  assert.equal(db.collections.get('safety_scores').length, 1);
  assert.equal(db.collections.get('restaurant_outlets')[0].paymentMethodDefault, 'COD');
  assert.equal(db.collections.get('restaurant_outlets')[0].publishedSafetyScore, 92);
  assert.equal(db.collections.get('restaurant_outlets')[0].fssaiNumber, '12821008000491');
  assert.equal(db.collections.get('policy_versions')[0].policyId, PHASE02_MIGRATION_ID);
  assert.equal(db.collections.get('policy_versions')[0].platformModel, 'GANGASAGAR_MARKETPLACE');

  // 3. Re-running apply mode is 100% idempotent
  const apply2 = await runPhase02BusinessModelMigration({ db, logger, dryRun: false });
  assert.equal(apply2.outletsNeedingCodDefault, 0);
  assert.equal(apply2.outletsUpdated, 0);
  assert.equal(apply2.policyMarkerUpserted, 0);
  assert.equal(db.collections.get('policy_versions').length, 1);
  assert.equal(db.forbiddenOps.length, 0);
  assert.ok(LEGACY_ARCHIVAL_COLLECTIONS.length >= 12);

  console.log(
    '✓ Phase 02 safe migration dry-run, apply, and idempotency checks passed (CP-02.12).',
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
