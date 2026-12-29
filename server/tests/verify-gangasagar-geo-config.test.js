/**
 * Phase 04 — CP-04.01 Gangasagar GeoJSON Configuration Validation Suite
 */

const assert = require('node:assert/strict');
const { GANGASAGAR_PHASE1_REGIONS_RUNTIME } = require('../dist/config/business-config.js');
const {
  computeHaversineKm,
  loadDefaultGangasagarGeoConfig,
  validateGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');

console.log('--- Starting Gangasagar Geo Config Validation Suite (CP-04.01) ---');

// 1. Default JSON passes strict schema, CRS, closure, bounding box & Haversine radius checks
const config = loadDefaultGangasagarGeoConfig();
assert.equal(config.crs, 'EPSG:4326');
assert.equal(config.sourceMode, 'DERIVED_FROM_VERIFIED_CENTERS');
assert.equal(config.activePhase1Regions.length, 3);
assert.deepEqual(config.inactiveRegionIds, ['kachuberia', 'chemaguri_dhablat']);
assert.deepEqual(config.overlapTieBreakPriority, [
  'region_2_krishnanagar',
  'region_4_kalibazar',
  'region_5_rudranagar_bazar',
]);

// 2. Centers, radii, hub flag, and localities match business-config.ts verbatim
for (const expected of GANGASAGAR_PHASE1_REGIONS_RUNTIME) {
  const actual = config.activePhase1Regions.find((r) => r.regionId === expected.regionId);
  assert.ok(actual, `Missing region ${expected.regionId}`);
  assert.equal(actual.centerLat, expected.centerLat);
  assert.equal(actual.centerLng, expected.centerLng);
  assert.equal(actual.radiusKm, expected.radiusKm);
  assert.equal(actual.isCentralHub, expected.isCentralHub);
  assert.deepEqual(actual.localities, [...expected.localities]);
  assert.equal(actual.boundary.coordinates[0].length, 9, '8-point closed ring must have 9 coords');
  for (const [lng, lat] of actual.boundary.coordinates[0]) {
    const d = computeHaversineKm(actual.centerLat, actual.centerLng, lat, lng);
    assert.ok(Math.abs(d - actual.radiusKm) < 0.05, `Vertex distance mismatch: ${d}`);
  }
}

// 3. Kalibazar alternateCenterRef stays null (never invented)
const kalibazar = config.activePhase1Regions.find((r) => r.regionId === 'region_4_kalibazar');
assert.equal(kalibazar.alternateCenterRef, null);

// 4. Reject open polygon ring
const openRing = structuredClone(config);
openRing.activePhase1Regions[0].boundary.coordinates[0].pop();
assert.throws(() => validateGangasagarGeoConfig(openRing));

// 5. Reject swapped [lat, lng] vertex
const swapped = structuredClone(config);
const [lng0, lat0] = swapped.activePhase1Regions[0].boundary.coordinates[0][0];
swapped.activePhase1Regions[0].boundary.coordinates[0][0] = [lat0, lng0];
swapped.activePhase1Regions[0].boundary.coordinates[0][8] = [lat0, lng0];
assert.throws(() => validateGangasagarGeoConfig(swapped));

// 6. Reject wrong CRS
const badCrs = structuredClone(config);
badCrs.crs = 'EPSG:3857';
assert.throws(() => validateGangasagarGeoConfig(badCrs));

console.log('✓ All Gangasagar GeoJSON configuration validation checks passed (CP-04.01).');
