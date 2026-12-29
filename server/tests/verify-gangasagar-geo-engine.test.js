/**
 * Phase 04 — CP-04.07+ Gangasagar GeoJSON Boundary & Geolocation Engine Suite
 */

const assert = require('node:assert/strict');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');
const {
  buildCirclePolygon,
  getRegionGeoJsonFeatureCollection,
  isPointInPolygon,
  isPointInRegionRadius,
  isValidBoundingBox,
} = require('../dist/modules/geolocation/gangasagar-geo.service.js');

console.log('--- Starting Gangasagar GeoJSON Boundary Suite (CP-04.07) ---');

const config = loadDefaultGangasagarGeoConfig();

// 1. FeatureCollection mirrors the 3 Phase 1 regions in EPSG:4326
const fc = getRegionGeoJsonFeatureCollection(config);
assert.equal(fc.type, 'FeatureCollection');
assert.equal(fc.crs, 'EPSG:4326');
assert.equal(fc.features.length, 3);
for (const feature of fc.features) {
  assert.equal(feature.geometry.type, 'Polygon');
  const ring = feature.geometry.coordinates[0];
  assert.equal(ring.length, 9);
  assert.deepEqual(ring[0], ring[ring.length - 1]);
}

// 2. Generated 8-point circle matches stored config polygon verbatim
for (const region of config.activePhase1Regions) {
  const rebuilt = buildCirclePolygon(region.centerLat, region.centerLng, region.radiusKm, 8);
  assert.deepEqual(rebuilt.coordinates, region.boundary.coordinates);
  assert.equal(isValidBoundingBox(region.boundingBox), true);
  assert.equal(isPointInPolygon(region.centerLat, region.centerLng, region.boundary), true);
  assert.equal(isPointInRegionRadius(region.centerLat, region.centerLng, region), true);
}

// 3. Points well outside Gangasagar (e.g. Salt Lake Sector V, Kolkata) must return false
const kolkataLat = 22.5806;
const kolkataLng = 88.4317;
for (const region of config.activePhase1Regions) {
  assert.equal(isPointInPolygon(kolkataLat, kolkataLng, region.boundary), false);
  assert.equal(isPointInRegionRadius(kolkataLat, kolkataLng, region), false);
}

// 4. Reject invalid bounding box & segment counts
assert.equal(isValidBoundingBox({ minLng: 88.2, minLat: 21.6, maxLng: 88.1, maxLat: 21.8 }), false);
assert.throws(() => buildCirclePolygon(21.73, 88.10575, 5, 2));

console.log(
  '✓ GeoJSON boundary generation, containment, and FeatureCollection verified (CP-04.07).',
);
