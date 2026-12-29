/**
 * Phase 04 — CP-04.17+ Gangasagar Geolocation Operations Suite
 * (Rider-region association, out-of-service handling, region config APIs & edge cases)
 */

const assert = require('node:assert/strict');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');
const {
  associateRiderWithRegion,
  isRiderEligibleForRegion,
  selectNearestEligibleRider,
} = require('../dist/modules/geolocation/gangasagar-geo.service.js');

console.log('--- Starting Gangasagar Geolocation Operations Suite (CP-04.17) ---');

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
// rider_overlap_01 and rider_rudra_01 tie at 0 km -> lexical riderId wins
assert.equal(pickedRudra.rider.riderId, 'rider_overlap_01');
assert.equal(pickedRudra.distanceKm, 0);

// Only rider_overlap_01 is eligible for Krishnanagar even though rider_kali_01 is physically there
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

console.log('✓ Rider-region association & dispatch eligibility verified (CP-04.17).');
