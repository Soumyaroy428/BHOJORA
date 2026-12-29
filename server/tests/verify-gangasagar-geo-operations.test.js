/**
 * Phase 04 — CP-04.17+ Gangasagar Geolocation Operations Suite
 * (Rider-region association, out-of-service handling, region config APIs & edge cases)
 */

const assert = require('node:assert/strict');
const express = require('express');
const { createErrorHandler } = require('../dist/middleware/error-handler.js');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');
const {
  associateRiderWithRegion,
  buildOutOfServiceGuidance,
  isRiderEligibleForRegion,
  selectNearestEligibleRider,
} = require('../dist/modules/geolocation/gangasagar-geo.service.js');
const { createGeolocationRouter } = require('../dist/modules/geolocation/geolocation.routes.js');

console.log('--- Starting Gangasagar Geolocation Operations Suite (CP-04.17–04.19) ---');

const config = loadDefaultGangasagarGeoConfig();
const krishnanagar = config.activePhase1Regions.find((r) => r.regionId === 'region_2_krishnanagar');
const rudranagar = config.activePhase1Regions.find(
  (r) => r.regionId === 'region_5_rudranagar_bazar',
);
const kalibazar = config.activePhase1Regions.find((r) => r.regionId === 'region_4_kalibazar');
assert.ok(krishnanagar && rudranagar && kalibazar);

// 1. Rider assigned by coordinates to central hub
const riderRudra = associateRiderWithRegion(
  { riderId: 'rider_rudra_01', lat: rudranagar.centerLat, lng: rudranagar.centerLng },
  config,
);
assert.ok(riderRudra);
assert.equal(riderRudra.homeRegionId, 'region_5_rudranagar_bazar');
assert.equal(riderRudra.assignmentSource, 'COORDINATES');
assert.equal(isRiderEligibleForRegion(riderRudra, 'region_5_rudranagar_bazar'), true);

// 2. Rider assigned in Krishnanagar-Rudranagar overlap serves both regions
const krToRuMidLat = (krishnanagar.centerLat + rudranagar.centerLat) / 2;
const krToRuMidLng = (krishnanagar.centerLng + rudranagar.centerLng) / 2;
const nearKrLat = krToRuMidLat + (krishnanagar.centerLat - krToRuMidLat) * 0.4;
const nearKrLng = krToRuMidLng + (krishnanagar.centerLng - krToRuMidLng) * 0.4;

const riderOverlap = associateRiderWithRegion(
  { riderId: 'rider_overlap_01', lat: nearKrLat, lng: nearKrLng },
  config,
);
assert.ok(riderOverlap);
assert.equal(riderOverlap.isOverlap, true);
assert.equal(riderOverlap.homeRegionId, 'region_2_krishnanagar');
assert.equal(isRiderEligibleForRegion(riderOverlap, 'region_2_krishnanagar'), true);
assert.equal(isRiderEligibleForRegion(riderOverlap, 'region_5_rudranagar_bazar'), true);
assert.equal(isRiderEligibleForRegion(riderOverlap, 'region_4_kalibazar'), false);

// 3. Preferred active region adds eligibility; inactive/unknown IDs are strictly ignored
const riderPreferred = associateRiderWithRegion(
  {
    riderId: 'rider_kali_01',
    locality: 'Gangasagar',
    preferredRegionIds: [
      'region_5_rudranagar_bazar',
      'region_4_kalibazar',
      'kachuberia',
      'unknown_zone',
    ],
  },
  config,
);
assert.ok(riderPreferred);
assert.equal(riderPreferred.homeRegionId, 'region_4_kalibazar');
assert.equal(riderPreferred.assignmentSource, 'LOCALITY');
assert.deepEqual(riderPreferred.activeRegionIds, [
  'region_4_kalibazar',
  'region_5_rudranagar_bazar',
]);
assert.equal(isRiderEligibleForRegion(riderPreferred, 'kachuberia'), false);

// 4. Nearest eligible rider selection respects region eligibility & tie-breaks by riderId
const candidates = [
  { ...riderPreferred, currentLat: krishnanagar.centerLat, currentLng: krishnanagar.centerLng },
  { ...riderOverlap, currentLat: rudranagar.centerLat, currentLng: rudranagar.centerLng },
  { ...riderRudra, currentLat: rudranagar.centerLat, currentLng: rudranagar.centerLng },
];

const pickedRudra = selectNearestEligibleRider(
  rudranagar.centerLat,
  rudranagar.centerLng,
  'region_5_rudranagar_bazar',
  candidates,
);
assert.ok(pickedRudra);
assert.equal(pickedRudra.rider.riderId, 'rider_overlap_01');
assert.equal(pickedRudra.distanceKm, 0);

const pickedKr = selectNearestEligibleRider(
  krishnanagar.centerLat,
  krishnanagar.centerLng,
  'region_2_krishnanagar',
  candidates,
);
assert.ok(pickedKr);
assert.equal(pickedKr.rider.riderId, 'rider_overlap_01');

assert.equal(
  selectNearestEligibleRider(rudranagar.centerLat, rudranagar.centerLng, 'kachuberia', candidates),
  null,
);

// 5. Reject out-of-service / inactive assignments and invalid inputs
assert.equal(
  associateRiderWithRegion({ riderId: 'rider_kol', lat: 22.5806, lng: 88.4317 }, config),
  null,
);
assert.equal(
  associateRiderWithRegion({ riderId: 'rider_inactive', locality: 'Kachuberia' }, config),
  null,
);
assert.throws(
  () => associateRiderWithRegion({ riderId: '  ', locality: 'Mandirtala' }, config),
  RangeError,
);
assert.throws(
  () => associateRiderWithRegion({ riderId: 'rider_x', lat: 21.73 }, config),
  RangeError,
);
assert.throws(() => associateRiderWithRegion({ riderId: 'rider_x' }, config), RangeError);
assert.throws(
  () => selectNearestEligibleRider(95, 88.1, 'region_5_rudranagar_bazar', candidates),
  RangeError,
);

// 6. Out-of-service-area handling: bilingual guidance + nearest active distance (CP-04.18)
const kolkataGuidance = buildOutOfServiceGuidance({ lat: 22.5806, lng: 88.4317 }, config);
assert.equal(kolkataGuidance.code, 'OUT_OF_SERVICE_AREA');
assert.equal(kolkataGuidance.allowOrdering, false);
assert.equal(kolkataGuidance.inactiveRegionId, null);
assert.ok(kolkataGuidance.nearestActiveRegion);
assert.ok(kolkataGuidance.nearestActiveRegion.outsideByKm > 80);
assert.equal(kolkataGuidance.activeRegionNames.length, 3);
assert.ok(kolkataGuidance.messageEn.includes('Nearest active zone:'));
assert.ok(kolkataGuidance.messageBn.length > 0);
assert.ok(kolkataGuidance.suggestedActions.includes('CHANGE_LOCATION'));

const comingSoonGuidance = buildOutOfServiceGuidance(
  { inactiveRegionId: 'kachuberia', locality: 'Kachuberia' },
  config,
);
assert.equal(comingSoonGuidance.code, 'COMING_SOON_REGION');
assert.equal(comingSoonGuidance.allowOrdering, false);
assert.equal(comingSoonGuidance.inactiveRegionId, 'kachuberia');
assert.equal(comingSoonGuidance.nearestActiveRegion, null);
assert.ok(comingSoonGuidance.messageEn.includes('Kachuberia'));
assert.ok(comingSoonGuidance.messageBn.includes('Kachuberia'));
assert.ok(comingSoonGuidance.suggestedActions.includes('CHECK_LATER'));

assert.throws(() => buildOutOfServiceGuidance({ lat: 21.7 }, config), RangeError);

async function verifyRegionConfigApis() {
  // 7. Read-only region configuration APIs (CP-04.19)
  const app = express();
  app.use('/api/v1', createGeolocationRouter({ geoConfig: config }));
  app.use(createErrorHandler({ error() {}, warn() {}, info() {}, debug() {} }));

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const listResp = await fetch(`${baseUrl}/geolocation/regions`);
    assert.equal(listResp.status, 200);
    const listBody = await listResp.json();
    assert.equal(listBody.data.cityCode, 'GANGASAGAR');
    assert.equal(listBody.data.crs, 'EPSG:4326');
    assert.equal(listBody.data.regions.length, 3);
    assert.deepEqual(listBody.data.inactiveRegionIds, []);

    const listWithInactiveResp = await fetch(`${baseUrl}/geolocation/regions?includeInactive=true`);
    assert.equal(listWithInactiveResp.status, 200);
    const listWithInactive = await listWithInactiveResp.json();
    assert.deepEqual(listWithInactive.data.inactiveRegionIds, ['kachuberia', 'chemaguri_dhablat']);

    const badBool = await fetch(`${baseUrl}/geolocation/regions?includeInactive=maybe`);
    assert.equal(badBool.status, 400);

    const geoJsonResp = await fetch(`${baseUrl}/geolocation/regions.geojson`);
    assert.equal(geoJsonResp.status, 200);
    const geoJsonBody = await geoJsonResp.json();
    assert.equal(geoJsonBody.data.type, 'FeatureCollection');
    assert.equal(geoJsonBody.data.features.length, 3);

    const detailResp = await fetch(`${baseUrl}/geolocation/regions/region_4_kalibazar`);
    assert.equal(detailResp.status, 200);
    const detailBody = await detailResp.json();
    assert.equal(detailBody.data.regionId, 'region_4_kalibazar');
    assert.equal(detailBody.data.alternateCenterRef, null);
    assert.equal(detailBody.data.boundary.type, 'Polygon');

    const inactiveResp = await fetch(`${baseUrl}/geolocation/regions/kachuberia`);
    assert.equal(inactiveResp.status, 200);
    const inactiveBody = await inactiveResp.json();
    assert.equal(inactiveBody.data.isActive, false);
    assert.equal(inactiveBody.data.status, 'COMING_SOON_REGION');
    assert.equal(inactiveBody.data.boundary, null);

    const missingResp = await fetch(`${baseUrl}/geolocation/regions/salt_lake_sector_v`);
    assert.equal(missingResp.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(
    '✓ Rider-region, out-of-service handling & region config APIs verified (CP-04.17–04.19).',
  );
}

verifyRegionConfigApis().catch((err) => {
  console.error(err);
  process.exit(1);
});
