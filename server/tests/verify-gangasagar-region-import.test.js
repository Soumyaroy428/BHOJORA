/**
 * Phase 04 — CP-04.03 Gangasagar Region Importer Verification Suite
 */

const assert = require('node:assert/strict');
const {
  buildDeliveryRegionDocument,
  importGangasagarRegionById,
} = require('../dist/modules/geolocation/gangasagar-region-seed.js');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');

function createInMemoryRegionModel() {
  const store = new Map();
  return {
    store,
    async updateOne(filter, update, options) {
      assert.equal(options?.upsert, true);
      assert.equal(options?.runValidators, true);
      const id = filter.regionId;
      const existed = store.has(id);
      const prev = store.get(id);
      const next = update.$set;
      const changed = JSON.stringify(prev) !== JSON.stringify(next);
      store.set(id, structuredClone(next));
      return {
        upsertedCount: existed ? 0 : 1,
        matchedCount: existed ? 1 : 0,
        modifiedCount: existed && changed ? 1 : 0,
      };
    },
  };
}

async function main() {
  console.log('--- Starting Gangasagar Region Import Suite (CP-04.03) ---');
  const config = loadDefaultGangasagarGeoConfig();
  const model = createInMemoryRegionModel();

  // CP-04.03: Import Region 2 – Krishnanagar
  const first = await importGangasagarRegionById({
    model,
    regionId: 'region_2_krishnanagar',
    config,
  });
  assert.equal(first.regionId, 'region_2_krishnanagar');
  assert.equal(first.upserted, true);

  const saved = model.store.get('region_2_krishnanagar');
  assert.equal(saved.centerLat, 21.777352);
  assert.equal(saved.centerLng, 88.092519);
  assert.deepEqual(saved.centerPoint.coordinates, [88.092519, 21.777352]);
  assert.equal(saved.radiusKm, 5);
  assert.equal(saved.isCentralHub, false);
  assert.equal(saved.isActive, true);
  assert.deepEqual(saved.localities, ['Mandirtala', 'Phuldubi', 'Krishnanagar']);

  // Repeat import must be 100% idempotent
  const second = await importGangasagarRegionById({
    model,
    regionId: 'region_2_krishnanagar',
    config,
  });
  assert.equal(second.upserted, false);
  assert.equal(second.matched, true);
  assert.equal(second.modified, false);
  assert.equal(model.store.size, 1);

  // Unknown regionId must throw clearly
  await assert.rejects(
    () => importGangasagarRegionById({ model, regionId: 'kachuberia', config }),
    /not found/,
  );

  // Document builder keeps CRS EPSG:4326 and closed ring
  const built = buildDeliveryRegionDocument(
    config.activePhase1Regions[0],
    config.crs,
    config.sourceMode,
  );
  assert.equal(built.crs, 'EPSG:4326');
  assert.equal(built.boundary.coordinates[0].length, 9);

  console.log('✓ Region 2 (Krishnanagar) import and idempotency verified (CP-04.03).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
