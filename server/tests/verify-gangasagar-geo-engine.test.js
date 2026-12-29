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
  getSupportedLocalities,
  haversineDistanceKm,
  isPointInBoundingBox,
  isPointInPolygon,
  isPointInRegionRadius,
  isValidBoundingBox,
  mapLocalityToRegion,
  normalizeLocalityKey,
  associateRestaurantWithRegion,
  canRestaurantServeRegion,
  resolveRegionOverlap,
  sortRegionsByDistance,
} = require('../dist/modules/geolocation/gangasagar-geo.service.js');
const {
  LocalGangasagarGeocodingProvider,
  geocodeAddress,
  reverseGeocode,
} = require('../dist/modules/geolocation/geocoding.service.js');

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

// 8. Overlap resolution: NEAREST_HAVERSINE_CENTER + overlapPriority tie-break (CP-04.12)
for (const region of config.activePhase1Regions) {
  const res = resolveRegionOverlap(region.centerLat, region.centerLng, config.activePhase1Regions);
  assert.equal(res.strategy, 'NEAREST_HAVERSINE_CENTER');
  assert.equal(res.matched, true);
  assert.equal(res.primaryRegion.regionId, region.regionId);
  assert.equal(res.distanceKm, 0);
}

// Point closer to Krishnanagar inside Rudranagar hub overlap picks Krishnanagar
const krToRuMid = {
  lat: (krishnanagar.centerLat + rudranagar.centerLat) / 2,
  lng: (krishnanagar.centerLng + rudranagar.centerLng) / 2,
};
const nearKrLat = krToRuMid.lat + (krishnanagar.centerLat - krToRuMid.lat) * 0.4;
const nearKrLng = krToRuMid.lng + (krishnanagar.centerLng - krToRuMid.lng) * 0.4;
const overlapRes = resolveRegionOverlap(nearKrLat, nearKrLng, config.activePhase1Regions);
assert.equal(overlapRes.matched, true);
assert.equal(overlapRes.isOverlap, true);
assert.equal(overlapRes.resolutionReason, 'NEAREST_CENTER');
assert.equal(overlapRes.primaryRegion.regionId, 'region_2_krishnanagar');
assert.ok(overlapRes.candidates[0].distanceKm < overlapRes.candidates[1].distanceKm);

// Polygon mode agrees on overlap resolution
const polyOverlapRes = resolveRegionOverlap(nearKrLat, nearKrLng, config.activePhase1Regions, {
  matchMode: 'POLYGON',
});
assert.equal(polyOverlapRes.matchMode, 'POLYGON');
assert.equal(polyOverlapRes.matched, true);
assert.equal(polyOverlapRes.primaryRegion.regionId, 'region_2_krishnanagar');

// Exact equidistant tie resolves via overlapPriority (Krishnanagar -> Kalibazar -> Rudranagar)
const tiedRegions = [
  { ...rudranagar, centerLat: 21.7, centerLng: 88.1, overlapPriority: 3 },
  { ...kalibazar, centerLat: 21.7, centerLng: 88.1, overlapPriority: 2 },
  { ...krishnanagar, centerLat: 21.7, centerLng: 88.1, overlapPriority: 1 },
];
const tieAll = resolveRegionOverlap(21.7, 88.1, tiedRegions);
assert.equal(tieAll.isOverlap, true);
assert.equal(tieAll.resolutionReason, 'TIE_BREAK_PRIORITY');
assert.equal(tieAll.primaryRegion.regionId, 'region_2_krishnanagar');

const tieKaliVsRudra = resolveRegionOverlap(21.7, 88.1, tiedRegions.slice(0, 2));
assert.equal(tieKaliVsRudra.resolutionReason, 'TIE_BREAK_PRIORITY');
assert.equal(tieKaliVsRudra.primaryRegion.regionId, 'region_4_kalibazar');

// Inactive regions excluded by default during overlap resolution
const inactiveRes = resolveRegionOverlap(rudranagar.centerLat, rudranagar.centerLng, withInactive);
assert.equal(
  inactiveRes.candidates.some((c) => c.regionId === 'kachuberia'),
  false,
);

// Out-of-service-area point (Kolkata)
const noMatchRes = resolveRegionOverlap(kolkataLat, kolkataLng, config.activePhase1Regions);
assert.equal(noMatchRes.matched, false);
assert.equal(noMatchRes.isOverlap, false);
assert.equal(noMatchRes.primaryRegion, null);
assert.equal(noMatchRes.distanceKm, null);
assert.equal(noMatchRes.resolutionReason, 'NO_MATCH');
assert.deepEqual(noMatchRes.candidates, []);

// 9. Locality mapping: exact, normalized, region name, substring, inactive & unmapped (CP-04.13)
assert.equal(normalizeLocalityKey('  Rudranagar-Bazar!!  '), 'rudranagar bazar');

const supported = getSupportedLocalities(config);
assert.equal(supported.length, 3);
for (const group of supported) {
  assert.equal(group.isActive, true);
  assert.ok(group.localities.length > 0);
  for (const locality of group.localities) {
    const mapped = mapLocalityToRegion(`  ${locality.toUpperCase()}  `, config);
    assert.equal(mapped.status, 'ACTIVE_MATCH');
    assert.equal(mapped.matchedBy, 'EXACT_LOCALITY');
    assert.equal(mapped.region.regionId, group.regionId);
  }
}

const byBaseName = mapLocalityToRegion('Kalibazar', config);
assert.equal(byBaseName.status, 'ACTIVE_MATCH');
assert.equal(byBaseName.matchedBy, 'REGION_NAME');
assert.equal(byBaseName.region.regionId, 'region_4_kalibazar');

const byId = mapLocalityToRegion('region_5_rudranagar_bazar', config);
assert.equal(byId.status, 'ACTIVE_MATCH');
assert.equal(byId.matchedBy, 'REGION_NAME');
assert.equal(byId.region.regionId, 'region_5_rudranagar_bazar');

const byLandmark = mapLocalityToRegion('Near Kapil Muni Temple Area, Gangasagar', config);
assert.equal(byLandmark.status, 'ACTIVE_MATCH');
assert.equal(byLandmark.matchedBy, 'SUBSTRING_LOCALITY');
assert.equal(byLandmark.region.regionId, 'region_4_kalibazar');

const byPhuldubi = mapLocalityToRegion('Phuldubi More', config);
assert.equal(byPhuldubi.status, 'ACTIVE_MATCH');
assert.equal(byPhuldubi.region.regionId, 'region_2_krishnanagar');

const inactiveKachuberia = mapLocalityToRegion('Kachuberia', config);
assert.equal(inactiveKachuberia.status, 'INACTIVE_REGION');
assert.equal(inactiveKachuberia.region, null);
assert.equal(inactiveKachuberia.inactiveRegionId, 'kachuberia');

const inactiveChemaguri = mapLocalityToRegion('Chemaguri Dhablat', config);
assert.equal(inactiveChemaguri.status, 'INACTIVE_REGION');
assert.equal(inactiveChemaguri.inactiveRegionId, 'chemaguri_dhablat');

for (const unknown of ['Salt Lake Sector V', '', '   ', 'ab']) {
  const unmapped = mapLocalityToRegion(unknown, config);
  assert.equal(unmapped.status, 'UNMAPPED');
  assert.equal(unmapped.region, null);
  assert.equal(unmapped.inactiveRegionId, null);
}

async function verifyGeocodingInterface() {
  // 10. Address geocoding interface & offline Gangasagar adapter (CP-04.14)
  const localProvider = new LocalGangasagarGeocodingProvider(config);

  const exactRes = await geocodeAddress('Mandirtala', localProvider);
  assert.ok(exactRes);
  assert.equal(exactRes.regionId, 'region_2_krishnanagar');
  assert.equal(exactRes.lat, krishnanagar.centerLat);
  assert.equal(exactRes.lng, krishnanagar.centerLng);
  assert.equal(exactRes.confidence, 'HIGH');
  assert.equal(exactRes.provider, 'LOCAL_GANGASAGAR_CONFIG');

  const landmarkRes = await geocodeAddress('Near Kapil Muni Temple Area', localProvider);
  assert.ok(landmarkRes);
  assert.equal(landmarkRes.regionId, 'region_4_kalibazar');
  assert.equal(landmarkRes.confidence, 'MEDIUM');

  const coordRes = await geocodeAddress('21.73, 88.10575', localProvider);
  assert.ok(coordRes);
  assert.equal(coordRes.regionId, 'region_5_rudranagar_bazar');
  assert.equal(coordRes.confidence, 'HIGH');

  assert.equal(await geocodeAddress('Kachuberia', localProvider), null);
  assert.equal(await geocodeAddress('Salt Lake Sector V', localProvider), null);
  assert.equal(await geocodeAddress('   ', localProvider), null);
  await assert.rejects(() => geocodeAddress('99, 88.1', localProvider), RangeError);

  const revMatched = await reverseGeocode(
    rudranagar.centerLat,
    rudranagar.centerLng,
    localProvider,
  );
  assert.ok(revMatched);
  assert.equal(revMatched.regionId, 'region_5_rudranagar_bazar');
  assert.equal(await reverseGeocode(kolkataLat, kolkataLng, localProvider), null);
  await assert.rejects(() => reverseGeocode(21.7, 190, localProvider), RangeError);

  // Trust-boundary check: external provider returning invalid coordinates is rejected
  const buggyProvider = {
    name: 'BUGGY_STUB',
    async geocodeAddress() {
      return {
        lat: 120,
        lng: 88.1,
        formattedAddress: 'Invalid',
        locality: null,
        regionId: null,
        confidence: 'LOW',
        provider: 'BUGGY_STUB',
      };
    },
    async reverseGeocode() {
      return null;
    },
  };
  await assert.rejects(() => geocodeAddress('anywhere', buggyProvider), RangeError);
}
const express = require('express');
const { createErrorHandler } = require('../dist/middleware/error-handler.js');
const { createGeolocationRouter } = require('../dist/modules/geolocation/geolocation.routes.js');

async function verifyServiceabilityApi() {
  // 11. Customer serviceability & localities HTTP API (CP-04.15)
  const app = express();
  app.use('/api/v1', createGeolocationRouter({ geoConfig: config }));
  app.use(createErrorHandler({ error() {}, warn() {}, info() {}, debug() {} }));

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const locResp = await fetch(`${baseUrl}/geolocation/localities`);
    assert.equal(locResp.status, 200);
    const locBody = await locResp.json();
    assert.equal(locBody.data.cityCode, 'GANGASAGAR');
    assert.equal(locBody.data.regions.length, 3);
    assert.deepEqual(locBody.data.inactiveRegionIds, ['kachuberia', 'chemaguri_dhablat']);

    const coordOk = await fetch(`${baseUrl}/geolocation/serviceability?lat=21.73&lng=88.10575`);
    assert.equal(coordOk.status, 200);
    const coordBody = await coordOk.json();
    assert.equal(coordBody.data.serviceable, true);
    assert.equal(coordBody.data.status, 'SERVICEABLE');
    assert.equal(coordBody.data.matchSource, 'COORDINATES');
    assert.equal(coordBody.data.region.regionId, 'region_5_rudranagar_bazar');

    const locOk = await fetch(`${baseUrl}/geolocation/serviceability?locality=Mandirtala`);
    assert.equal(locOk.status, 200);
    const locOkBody = await locOk.json();
    assert.equal(locOkBody.data.serviceable, true);
    assert.equal(locOkBody.data.matchSource, 'LOCALITY');
    assert.equal(locOkBody.data.region.regionId, 'region_2_krishnanagar');

    const inactive = await fetch(`${baseUrl}/geolocation/serviceability?locality=Kachuberia`);
    assert.equal(inactive.status, 200);
    const inactiveBody = await inactive.json();
    assert.equal(inactiveBody.data.serviceable, false);
    assert.equal(inactiveBody.data.status, 'COMING_SOON_REGION');
    assert.equal(inactiveBody.data.inactiveRegionId, 'kachuberia');

    const kolkata = await fetch(`${baseUrl}/geolocation/serviceability?lat=22.5806&lng=88.4317`);
    assert.equal(kolkata.status, 200);
    const kolkataBody = await kolkata.json();
    assert.equal(kolkataBody.data.serviceable, false);
    assert.equal(kolkataBody.data.status, 'OUT_OF_SERVICE_AREA');
    assert.equal(kolkataBody.data.region, null);

    for (const query of [
      '',
      '?lat=21.73',
      '?lat=99&lng=88.1',
      '?lat=21.73&lng=88.10575&matchMode=INVALID',
    ]) {
      const badResp = await fetch(`${baseUrl}/geolocation/serviceability${query}`);
      assert.equal(badResp.status, 400, `Expected 400 for query "${query}"`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // 12. Restaurant-region association (CP-04.16)
  const restRudra = associateRestaurantWithRegion(
    { restaurantId: 'rest_rudra_01', lat: rudranagar.centerLat, lng: rudranagar.centerLng },
    config,
  );
  assert.ok(restRudra);
  assert.equal(restRudra.primaryRegionId, 'region_5_rudranagar_bazar');
  assert.equal(restRudra.assignmentSource, 'COORDINATES');
  assert.equal(canRestaurantServeRegion(restRudra, 'region_5_rudranagar_bazar'), true);

  const restOverlap = associateRestaurantWithRegion(
    { restaurantId: 'rest_overlap_01', lat: nearKrLat, lng: nearKrLng },
    config,
  );
  assert.ok(restOverlap);
  assert.equal(restOverlap.isOverlap, true);
  assert.equal(restOverlap.primaryRegionId, 'region_2_krishnanagar');
  assert.equal(canRestaurantServeRegion(restOverlap, 'region_2_krishnanagar'), true);
  assert.equal(canRestaurantServeRegion(restOverlap, 'region_5_rudranagar_bazar'), true);
  assert.equal(canRestaurantServeRegion(restOverlap, 'region_4_kalibazar'), false);

  const restLocality = associateRestaurantWithRegion(
    { restaurantId: 'rest_kali_01', locality: 'Light House More Bus Stand' },
    config,
  );
  assert.ok(restLocality);
  assert.equal(restLocality.primaryRegionId, 'region_4_kalibazar');
  assert.equal(restLocality.assignmentSource, 'LOCALITY');

  assert.equal(
    associateRestaurantWithRegion(
      { restaurantId: 'rest_kol', lat: kolkataLat, lng: kolkataLng },
      config,
    ),
    null,
  );
  assert.equal(
    associateRestaurantWithRegion(
      { restaurantId: 'rest_inactive', locality: 'Kachuberia' },
      config,
    ),
    null,
  );
  assert.throws(
    () => associateRestaurantWithRegion({ restaurantId: '  ', locality: 'Mandirtala' }, config),
    RangeError,
  );
  assert.throws(
    () => associateRestaurantWithRegion({ restaurantId: 'rest_x', lat: 21.73 }, config),
    RangeError,
  );
  assert.throws(
    () => associateRestaurantWithRegion({ restaurantId: 'rest_x' }, config),
    RangeError,
  );

  console.log(
    '✓ GeoJSON, Haversine, radius, polygon, overlap, locality, geocoding, API & restaurant-region verified (CP-04.07–04.16).',
  );
}

verifyGeocodingInterface()
  .then(() => verifyServiceabilityApi())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
