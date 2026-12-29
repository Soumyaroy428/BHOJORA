/**
 * Phase 04 — CP-04.02 DeliveryRegion Mongoose Model Verification Suite
 */

const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { COLLECTION_NAMES } = require('../dist/database/conventions.js');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');
const {
  DeliveryRegionSchema,
  getDeliveryRegionModel,
} = require('../dist/modules/geolocation/delivery-region.model.js');

console.log('--- Starting DeliveryRegion Model Verification Suite (CP-04.02) ---');

assert.equal(COLLECTION_NAMES.deliveryRegions, 'delivery_regions');

const conn = mongoose.createConnection();
const DeliveryRegionModel = getDeliveryRegionModel(conn);
assert.equal(DeliveryRegionModel.collection.name, 'delivery_regions');
assert.equal(getDeliveryRegionModel(conn), DeliveryRegionModel, 'Model factory must reuse model');

const config = loadDefaultGangasagarGeoConfig();
for (const region of config.activePhase1Regions) {
  const doc = new DeliveryRegionModel({
    regionId: region.regionId,
    displayName: region.displayName,
    crs: config.crs,
    centerLat: region.centerLat,
    centerLng: region.centerLng,
    centerPoint: { type: 'Point', coordinates: [region.centerLng, region.centerLat] },
    radiusKm: region.radiusKm,
    boundingBox: region.boundingBox,
    boundary: region.boundary,
    localities: region.localities,
    isCentralHub: region.isCentralHub,
    isActive: region.isActive,
    overlapPriority: region.overlapPriority,
    alternateCenterRef: region.alternateCenterRef,
    sourceMode: config.sourceMode,
  });
  const err = doc.validateSync();
  assert.equal(err, undefined, `Expected valid doc for ${region.regionId}: ${err?.message}`);
}

// Invalid open polygon must fail validation
const invalidDoc = new DeliveryRegionModel({
  regionId: 'region_bad',
  displayName: 'Bad Region',
  centerLat: 21.73,
  centerLng: 88.10575,
  centerPoint: { type: 'Point', coordinates: [88.10575, 21.73] },
  radiusKm: 5,
  boundingBox: { minLng: 88.0, minLat: 21.6, maxLng: 88.2, maxLat: 21.8 },
  boundary: {
    type: 'Polygon',
    coordinates: [
      [
        [88.0, 21.6],
        [88.2, 21.6],
        [88.2, 21.8],
        [88.0, 21.8],
      ],
    ],
  },
});
assert.ok(invalidDoc.validateSync(), 'Open polygon ring must fail Mongoose validation');

// Negative/zero radius must fail validation
const badRadiusDoc = new DeliveryRegionModel({
  ...invalidDoc.toObject(),
  radiusKm: 0,
  boundary: config.activePhase1Regions[0].boundary,
});
assert.ok(badRadiusDoc.validateSync(), 'Zero radius must fail validation');

// Schema must enforce strict mode & timestamps
assert.equal(DeliveryRegionSchema.get('strict'), true);
assert.equal(DeliveryRegionSchema.get('timestamps'), true);

console.log('✓ DeliveryRegion model schema and validation checks passed (CP-04.02).');
