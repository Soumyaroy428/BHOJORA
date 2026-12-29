/**
 * Phase 04 — CP-04.20 Gangasagar Geographic Edge Cases & Phase Gate Verification Suite
 */

const assert = require('node:assert/strict');
const express = require('express');
const { createErrorHandler } = require('../dist/middleware/error-handler.js');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');
const {
  assertValidLatLng,
  checkPointInRegionRadius,
  computeDestinationPoint,
  haversineDistanceKm,
  isPointInBoundingBox,
  isPointInPolygon,
  mapLocalityToRegion,
  resolveRegionOverlap,
} = require('../dist/modules/geolocation/gangasagar-geo.service.js');
const { createGeolocationRouter } = require('../dist/modules/geolocation/geolocation.routes.js');

console.log('--- Starting Gangasagar Geographic Edge Cases Suite (CP-04.20) ---');

const config = loadDefaultGangasagarGeoConfig();
const regions = config.activePhase1Regions;
const krishnanagar = regions.find((r) => r.regionId === 'region_2_krishnanagar');
const rudranagar = regions.find((r) => r.regionId === 'region_5_rudranagar_bazar');
const kalibazar = regions.find((r) => r.regionId === 'region_4_kalibazar');
assert.ok(krishnanagar && rudranagar && kalibazar);

// 1. All 8 cardinal/intercardinal bearings: just-inside vs just-outside radius for every Phase 1 region
for (const region of regions) {
  for (let bearing = 0; bearing < 360; bearing += 45) {
    const [inLng, inLat] = computeDestinationPoint(
      region.centerLat,
      region.centerLng,
      region.radiusKm - 0.05,
      bearing,
    );
    const [outLng, outLat] = computeDestinationPoint(
      region.centerLat,
      region.centerLng,
      region.radiusKm + 0.05,
      bearing,
    );
    assert.equal(
      checkPointInRegionRadius(inLat, inLng, region).inside,
      true,
      `${region.regionId} bearing ${bearing}° should be inside at -50m`,
    );
    assert.equal(
      checkPointInRegionRadius(outLat, outLng, region).inside,
      false,
      `${region.regionId} bearing ${bearing}° should be outside at +50m`,
    );
  }
}

// 2. Inscribed 8-point polygon chord-gap verification (why RADIUS is default matchMode)
const [chordLng, chordLat] = computeDestinationPoint(
  rudranagar.centerLat,
  rudranagar.centerLng,
  rudranagar.radiusKm - 0.05,
  22.5,
);
assert.equal(checkPointInRegionRadius(chordLat, chordLng, rudranagar).inside, true);
assert.equal(isPointInPolygon(chordLat, chordLng, rudranagar.boundary), false);

// 3. Extreme valid globe coordinates & ocean south of Sagar Island return safe NO_MATCH
const outPoints = [
  [21.5, 88.08], // Bay of Bengal south of Sagar Island
  [22.5806, 88.4317], // Salt Lake Sector V, Kolkata
  [0, 0], // Null Island
  [-90, 0], // South Pole
  [90, 0], // North Pole
  [21.73, -180], // Antimeridian West
  [21.73, 180], // Antimeridian East
];
for (const [lat, lng] of outPoints) {
  assertValidLatLng(lat, lng);
  const res = resolveRegionOverlap(lat, lng, regions);
  assert.equal(res.matched, false, `Expected NO_MATCH for (${lat}, ${lng})`);
  assert.equal(res.primaryRegion, null);
  assert.equal(res.resolutionReason, 'NO_MATCH');
}

// Antimeridian distance equivalence (21.73, -180) vs (21.73, 180) is 0 km
assert.ok(haversineDistanceKm(21.73, -180, 21.73, 180) < 0.001);

// 4. Boundary out-of-range & non-finite coordinates throw RangeError
const badCoords = [
  [90.0001, 88.1],
  [-90.0001, 88.1],
  [21.73, 180.0001],
  [21.73, -180.0001],
  [Number.NaN, 88.1],
  [21.73, Number.NaN],
  [Number.POSITIVE_INFINITY, 88.1],
  [21.73, Number.NEGATIVE_INFINITY],
];
for (const [lat, lng] of badCoords) {
  assert.throws(() => assertValidLatLng(lat, lng), RangeError);
}

// 5. All 6 input permutations produce identical deterministic tie-break ordering
const tied = [
  { ...krishnanagar, centerLat: 21.7, centerLng: 88.1, overlapPriority: 1 },
  { ...kalibazar, centerLat: 21.7, centerLng: 88.1, overlapPriority: 2 },
  { ...rudranagar, centerLat: 21.7, centerLng: 88.1, overlapPriority: 3 },
];
const permutations = [
  [tied[0], tied[1], tied[2]],
  [tied[0], tied[2], tied[1]],
  [tied[1], tied[0], tied[2]],
  [tied[1], tied[2], tied[0]],
  [tied[2], tied[0], tied[1]],
  [tied[2], tied[1], tied[0]],
];
for (const perm of permutations) {
  const res = resolveRegionOverlap(21.7, 88.1, perm);
  assert.equal(res.resolutionReason, 'TIE_BREAK_PRIORITY');
  assert.equal(res.primaryRegion.regionId, 'region_2_krishnanagar');
  assert.deepEqual(
    res.candidates.map((c) => c.regionId),
    ['region_2_krishnanagar', 'region_4_kalibazar', 'region_5_rudranagar_bazar'],
  );
}

// 6. Locality ambiguity, Unicode, whitespace & injection-safe inputs
const ambiguousConfig = {
  ...config,
  activePhase1Regions: [
    { ...krishnanagar, localities: ['Shared Market', 'Mandirtala'] },
    { ...kalibazar, localities: ['Shared Market', 'Gangasagar'] },
    rudranagar,
  ],
};
assert.equal(mapLocalityToRegion('Shared Market Near Pier', ambiguousConfig).status, 'UNMAPPED');
for (const unusual of ['   ', '!!!---///', 'গঙ্গাসাগর', 'a'.repeat(500)]) {
  const res = mapLocalityToRegion(unusual, config);
  assert.equal(res.status, 'UNMAPPED');
}

// 7. GeoJSON ring closure, bbox containment & verified Kalibazar alternateCenterRef invariant
for (const region of regions) {
  const ring = region.boundary.coordinates[0];
  assert.deepEqual(ring[0], ring[ring.length - 1]);
  for (const [lng, lat] of ring) {
    assert.equal(isPointInBoundingBox(lat, lng, region.boundingBox), true);
  }
}
assert.equal(config.sourceMode, 'DERIVED_FROM_VERIFIED_CENTERS');
assert.equal(kalibazar.alternateCenterRef, null);

async function verifyHttpEdgeCases() {
  // 8. Live HTTP API edge cases
  const app = express();
  app.use('/api/v1', createGeolocationRouter({ geoConfig: config }));
  app.use(createErrorHandler({ error() {}, warn() {}, info() {}, debug() {} }));

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const blankLoc = await fetch(`${baseUrl}/geolocation/serviceability?locality=%20%20`);
    assert.equal(blankLoc.status, 400);

    const dupCoord = await fetch(
      `${baseUrl}/geolocation/serviceability?lat=21.73&lat=22.0&lng=88.10575`,
    );
    assert.equal(dupCoord.status, 200);
    const dupBody = await dupCoord.json();
    assert.equal(dupBody.data.region.regionId, 'region_5_rudranagar_bazar');

    const chemaguri = await fetch(
      `${baseUrl}/geolocation/serviceability?locality=chemaguri_dhablat`,
    );
    assert.equal(chemaguri.status, 200);
    const chemaguriBody = await chemaguri.json();
    assert.equal(chemaguriBody.data.status, 'COMING_SOON_REGION');
    assert.equal(chemaguriBody.data.outOfServiceGuidance.allowOrdering, false);
    assert.equal(chemaguriBody.data.outOfServiceGuidance.inactiveRegionId, 'chemaguri_dhablat');

    const ocean = await fetch(`${baseUrl}/geolocation/serviceability?lat=21.5&lng=88.08`);
    assert.equal(ocean.status, 200);
    const oceanBody = await ocean.json();
    assert.equal(oceanBody.data.status, 'OUT_OF_SERVICE_AREA');
    assert.equal(oceanBody.data.outOfServiceGuidance.allowOrdering, false);
    assert.equal(
      oceanBody.data.outOfServiceGuidance.nearestActiveRegion.regionId,
      'region_4_kalibazar',
    );

    const traversal = await fetch(`${baseUrl}/geolocation/regions/..%2F..%2Fetc`);
    assert.equal(traversal.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('✓ All Gangasagar geographic edge cases verified (CP-04.20).');
}

verifyHttpEdgeCases().catch((err) => {
  console.error(err);
  process.exit(1);
});
