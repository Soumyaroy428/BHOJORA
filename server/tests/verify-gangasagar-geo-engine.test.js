/**
 * Phase 04 — CP-04.07+ Gangasagar GeoJSON Boundary & Geolocation Engine Suite
 */

const assert = require('node:assert/strict');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');
const {
  assertValidLatLng,
  buildCirclePolygon,
  checkPointInRegionRadius,
  computeDestinationPoint,
  findRegionsContainingPoint,
  findRegionsWithinRadius,
  getRegionGeoJsonFeatureCollection,
  haversineDistanceKm,
  isPointInBoundingBox,
  isPointInPolygon,
  isPointInRegionRadius,
  isValidBoundingBox,
  sortRegionsByDistance,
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

// 5. Haversine distance validation, symmetry, antipodal stability & sorting (CP-04.09)
const krishnanagar = config.activePhase1Regions.find((r) => r.regionId === 'region_2_krishnanagar');
const rudranagar = config.activePhase1Regions.find(
  (r) => r.regionId === 'region_5_rudranagar_bazar',
);
const kalibazar = config.activePhase1Regions.find((r) => r.regionId === 'region_4_kalibazar');
assert.ok(krishnanagar && rudranagar && kalibazar);

assert.equal(
  haversineDistanceKm(
    rudranagar.centerLat,
    rudranagar.centerLng,
    rudranagar.centerLat,
    rudranagar.centerLng,
  ),
  0,
);
const dKR = haversineDistanceKm(
  krishnanagar.centerLat,
  krishnanagar.centerLng,
  rudranagar.centerLat,
  rudranagar.centerLng,
);
const dRK = haversineDistanceKm(
  rudranagar.centerLat,
  rudranagar.centerLng,
  krishnanagar.centerLat,
  krishnanagar.centerLng,
);
assert.equal(dKR, dRK);
assert.ok(dKR > 1 && dKR < 15, `Expected Krishnanagar-Rudranagar ~5-10km, got ${dKR}`);

const dGangasagarKolkata = haversineDistanceKm(
  rudranagar.centerLat,
  rudranagar.centerLng,
  kolkataLat,
  kolkataLng,
);
assert.ok(
  dGangasagarKolkata > 95 && dGangasagarKolkata < 120,
  `Expected Gangasagar-Kolkata ~100-110km, got ${dGangasagarKolkata}`,
);

const antipodalKm = haversineDistanceKm(0, 0, 0, 180);
assert.ok(Number.isFinite(antipodalKm) && Math.abs(antipodalKm - Math.PI * 6371.0088) < 0.01);

assert.throws(() => assertValidLatLng(91, 88), RangeError);
assert.throws(() => assertValidLatLng(-91, 88), RangeError);
assert.throws(() => assertValidLatLng(21.7, 181), RangeError);
assert.throws(() => assertValidLatLng(21.7, -181), RangeError);
assert.throws(() => assertValidLatLng(Number.NaN, 88), RangeError);
assert.throws(() => haversineDistanceKm(21.7, 88.1, Number.POSITIVE_INFINITY, 88.1), RangeError);

for (const region of config.activePhase1Regions) {
  const sorted = sortRegionsByDistance(
    region.centerLat,
    region.centerLng,
    config.activePhase1Regions,
  );
  assert.equal(sorted[0].region.regionId, region.regionId);
  assert.equal(sorted[0].distanceKm, 0);
  assert.ok(sorted[0].distanceKm <= sorted[1].distanceKm);
  assert.ok(sorted[1].distanceKm <= sorted[2].distanceKm);
}

// Tie-break ordering uses overlapPriority when distances are identical
const tiedSorted = sortRegionsByDistance(21.7, 88.1, [
  { regionId: 'region_5_rudranagar_bazar', centerLat: 21.7, centerLng: 88.1, overlapPriority: 3 },
  { regionId: 'region_4_kalibazar', centerLat: 21.7, centerLng: 88.1, overlapPriority: 2 },
  { regionId: 'region_2_krishnanagar', centerLat: 21.7, centerLng: 88.1, overlapPriority: 1 },
]);
assert.deepEqual(
  tiedSorted.map((entry) => entry.region.regionId),
  ['region_2_krishnanagar', 'region_4_kalibazar', 'region_5_rudranagar_bazar'],
);

// 6. Radius checking: inside/outside boundary margin, invalid radius & active filtering (CP-04.10)
const centerCheck = checkPointInRegionRadius(
  rudranagar.centerLat,
  rudranagar.centerLng,
  rudranagar,
);
assert.equal(centerCheck.inside, true);
assert.equal(centerCheck.distanceKm, 0);
assert.equal(centerCheck.marginKm, rudranagar.radiusKm);
assert.equal(centerCheck.regionId, rudranagar.regionId);

const [insideLng, insideLat] = computeDestinationPoint(
  krishnanagar.centerLat,
  krishnanagar.centerLng,
  krishnanagar.radiusKm - 0.05,
  90,
);
const insideEdge = checkPointInRegionRadius(insideLat, insideLng, krishnanagar);
assert.equal(insideEdge.inside, true);
assert.ok(insideEdge.marginKm > 0);

const [outsideLng, outsideLat] = computeDestinationPoint(
  krishnanagar.centerLat,
  krishnanagar.centerLng,
  krishnanagar.radiusKm + 0.05,
  90,
);
const outsideEdge = checkPointInRegionRadius(outsideLat, outsideLng, krishnanagar);
assert.equal(outsideEdge.inside, false);
assert.ok(outsideEdge.marginKm < 0);

assert.throws(
  () =>
    checkPointInRegionRadius(krishnanagar.centerLat, krishnanagar.centerLng, {
      ...krishnanagar,
      radiusKm: 0,
    }),
  RangeError,
);
assert.throws(
  () =>
    checkPointInRegionRadius(krishnanagar.centerLat, krishnanagar.centerLng, {
      ...krishnanagar,
      radiusKm: -5,
    }),
  RangeError,
);
assert.throws(
  () =>
    checkPointInRegionRadius(krishnanagar.centerLat, krishnanagar.centerLng, {
      ...krishnanagar,
      radiusKm: Number.NaN,
    }),
  RangeError,
);

const radiusMatches = findRegionsWithinRadius(
  rudranagar.centerLat,
  rudranagar.centerLng,
  config.activePhase1Regions,
);
assert.ok(radiusMatches.length >= 1);
assert.equal(radiusMatches[0].regionId, rudranagar.regionId);

const withInactive = [
  ...config.activePhase1Regions,
  {
    ...rudranagar,
    regionId: 'kachuberia',
    isActive: false,
    overlapPriority: 1,
  },
];
assert.equal(
  findRegionsWithinRadius(rudranagar.centerLat, rudranagar.centerLng, withInactive).some(
    (m) => m.regionId === 'kachuberia',
  ),
  false,
);
assert.equal(
  findRegionsWithinRadius(rudranagar.centerLat, rudranagar.centerLng, withInactive, {
    activeOnly: false,
  }).some((m) => m.regionId === 'kachuberia'),
  true,
);
assert.deepEqual(findRegionsWithinRadius(kolkataLat, kolkataLng, config.activePhase1Regions), []);

// 7. Polygon checking: vertices, edge midpoints, holes, bbox fast reject & region matching (CP-04.11)
for (const region of config.activePhase1Regions) {
  const ring = region.boundary.coordinates[0];
  const v0 = ring[0];
  const v1 = ring[1];
  assert.equal(isPointInBoundingBox(region.centerLat, region.centerLng, region.boundingBox), true);
  assert.equal(isPointInBoundingBox(kolkataLat, kolkataLng, region.boundingBox), false);
  // Vertex lies deterministically inside polygon
  assert.equal(isPointInPolygon(v0[1], v0[0], region.boundary), true);
  // Edge midpoint lies deterministically inside polygon
  const midLng = (v0[0] + v1[0]) / 2;
  const midLat = (v0[1] + v1[1]) / 2;
  assert.equal(isPointInPolygon(midLat, midLng, region.boundary), true);
}

const polygonWithHole = {
  type: 'Polygon',
  coordinates: [
    [
      [88.0, 21.6],
      [88.2, 21.6],
      [88.2, 21.8],
      [88.0, 21.8],
      [88.0, 21.6],
    ],
    [
      [88.08, 21.68],
      [88.12, 21.68],
      [88.12, 21.72],
      [88.08, 21.72],
      [88.08, 21.68],
    ],
  ],
};
assert.equal(isPointInPolygon(21.7, 88.1, polygonWithHole), false);
assert.equal(isPointInPolygon(21.64, 88.04, polygonWithHole), true);
assert.throws(() => isPointInPolygon(95, 88.1, polygonWithHole), RangeError);
assert.throws(() => findRegionsContainingPoint(21.7, 200, config.activePhase1Regions), RangeError);

const polyMatches = findRegionsContainingPoint(
  rudranagar.centerLat,
  rudranagar.centerLng,
  config.activePhase1Regions,
);
assert.ok(polyMatches.length >= 1);
assert.equal(polyMatches[0].regionId, rudranagar.regionId);
assert.equal(
  findRegionsContainingPoint(rudranagar.centerLat, rudranagar.centerLng, withInactive).some(
    (m) => m.regionId === 'kachuberia',
  ),
  false,
);
assert.equal(
  findRegionsContainingPoint(rudranagar.centerLat, rudranagar.centerLng, withInactive, {
    activeOnly: false,
  }).some((m) => m.regionId === 'kachuberia'),
  true,
);
assert.deepEqual(
  findRegionsContainingPoint(kolkataLat, kolkataLng, config.activePhase1Regions),
  [],
);

console.log(
  '✓ GeoJSON boundary generation, Haversine distance, radius & polygon checking verified (CP-04.07–04.11).',
);
