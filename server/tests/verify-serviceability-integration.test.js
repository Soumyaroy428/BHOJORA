/**
 * Phase 06 — CP-06.06 Location-Based Serviceability Integration Suite
 * Verifies TEST A–D, E, F, G, I, J, L against the real Express geolocation router
 * and InMemoryRestaurantStore / InMemoryCatalogStore.
 */

const assert = require('node:assert/strict');
const express = require('express');
const { createErrorHandler } = require('../dist/middleware/error-handler.js');
const {
  loadDefaultGangasagarGeoConfig,
} = require('../dist/modules/geolocation/gangasagar-config.validator.js');
const { createGeolocationRouter } = require('../dist/modules/geolocation/geolocation.routes.js');
const { OUT_OF_SERVICE_MESSAGE } = require('../dist/modules/geolocation/serviceability.service.js');
const { InMemoryRestaurantStore } = require('../dist/modules/restaurant/restaurant.store.js');
const { InMemoryCatalogStore } = require('../dist/modules/catalog/catalog.store.js');

console.log('--- Starting Serviceability Integration Suite (CP-06.06) ---');

const FULL_DAY_SLOTS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((dayOfWeek) => ({
  dayOfWeek,
  openTime: '00:00',
  closeTime: '23:59',
  isClosed: false,
}));

function makeOutlet(overrides) {
  const now = new Date();
  return {
    outletId: overrides.outletId,
    restaurantId: overrides.restaurantId,
    ownerUserId: 'owner_test_1',
    brandName: overrides.name,
    name: overrides.name,
    slug: overrides.outletId,
    zoneId: 'SOUTH_KOLKATA',
    wardOrBorough: 'Sagar Block',
    streetAddress: 'Main Road',
    landmark: 'Bazar',
    locality: overrides.locality,
    city: 'Gangasagar',
    postalCode: '743373',
    location: { type: 'Point', coordinates: [overrides.lng, overrides.lat] },
    cuisines: overrides.cuisines ?? ['Bengali', 'Biryani'],
    prepTimeMinutes: 25,
    deliveryRadiusMeters: overrides.deliveryRadiusMeters ?? 5000,
    operatingSlots: overrides.operatingSlots ?? FULL_DAY_SLOTS,
    status: overrides.status ?? 'ACTIVE',
    fssaiLicenseNumber: '12345678901234',
    fssaiExpiresOn: '2028-12-31',
    fssaiVerificationStatus: 'VERIFIED',
    platformInspectionStatus: overrides.platformInspectionStatus ?? 'NOT_INSPECTED',
    publishedSafetyScore: null,
    createdAt: now,
    updatedAt: now,
  };
}

function makeItem(overrides) {
  const now = new Date();
  return {
    itemId: overrides.itemId,
    outletId: overrides.outletId,
    restaurantId: overrides.restaurantId,
    categoryId: overrides.categoryId ?? 'cat_main',
    title: overrides.title,
    description: overrides.description ?? 'Freshly cooked in Gangasagar',
    pricePaise: overrides.pricePaise,
    gstTaxSlab: 'RESTAURANT_5_PCT',
    dietaryType: overrides.dietaryType ?? 'NON_VEG',
    allergens: [],
    allergenDisclosureConfirmed: true,
    imageUrl: null,
    isAvailable: overrides.isAvailable ?? true,
    dailyStockRemaining: overrides.dailyStockRemaining ?? 10,
    prepTimeMinutes: 20,
    variants: [],
    addonGroups: [],
    createdByUserId: 'owner_test_1',
    updatedByUserId: 'owner_test_1',
    createdAt: now,
    updatedAt: now,
  };
}

async function run() {
  const config = loadDefaultGangasagarGeoConfig();
  const restaurantStore = new InMemoryRestaurantStore();
  const catalogStore = new InMemoryCatalogStore();

  // Region 5 (Rudranagar Bazar) — active, 5 km radius
  await restaurantStore.upsertOutlet(
    makeOutlet({
      outletId: 'out_rudra_active',
      restaurantId: 'rest_rudra_active',
      name: 'Rudranagar Spice Kitchen',
      locality: 'Rudranagar Bazar',
      lat: 21.73,
      lng: 88.10575,
      deliveryRadiusMeters: 5000,
    }),
  );

  // Region 5 — active but tiny 1 km delivery radius (TEST G)
  await restaurantStore.upsertOutlet(
    makeOutlet({
      outletId: 'out_rudra_short_radius',
      restaurantId: 'rest_rudra_short_radius',
      name: 'Short Radius Tiffin',
      locality: 'Rudranagar Bazar',
      lat: 21.748, // ~2 km north of Rudranagar center
      lng: 88.10575,
      deliveryRadiusMeters: 1000,
    }),
  );

  // Region 5 — offline/temporarily closed (TEST F)
  await restaurantStore.upsertOutlet(
    makeOutlet({
      outletId: 'out_rudra_offline',
      restaurantId: 'rest_rudra_offline',
      name: 'Offline Dhaba',
      locality: 'Rudranagar Bazar',
      lat: 21.7305,
      lng: 88.1058,
      status: 'TEMPORARILY_CLOSED',
    }),
  );

  // Region 5 — suspended platform status (TEST F)
  await restaurantStore.upsertOutlet(
    makeOutlet({
      outletId: 'out_rudra_suspended',
      restaurantId: 'rest_rudra_suspended',
      name: 'Suspended Eatery',
      locality: 'Rudranagar Bazar',
      lat: 21.7302,
      lng: 88.1052,
      platformInspectionStatus: 'SUSPENDED',
    }),
  );

  // Region 2 (Krishnanagar) — active, 4 km radius
  await restaurantStore.upsertOutlet(
    makeOutlet({
      outletId: 'out_krishna_active',
      restaurantId: 'rest_krishna_active',
      name: 'Krishnanagar Coastal Meals',
      locality: 'Krishnanagar',
      lat: 21.777352,
      lng: 88.092519,
      cuisines: ['Bengali', 'Seafood'],
      deliveryRadiusMeters: 4000,
    }),
  );

  // Region 4 (Kalibazar) — active, 4 km radius
  await restaurantStore.upsertOutlet(
    makeOutlet({
      outletId: 'out_kali_active',
      restaurantId: 'rest_kali_active',
      name: 'Kalibazar Veg Rasoi',
      locality: 'Kalibazar',
      lat: 21.670843,
      lng: 88.078756,
      cuisines: ['Bengali', 'Pure Veg'],
      deliveryRadiusMeters: 4000,
    }),
  );

  // Menu items
  await catalogStore.createMenuItem(
    makeItem({
      itemId: 'item_biryani_rudra',
      outletId: 'out_rudra_active',
      restaurantId: 'rest_rudra_active',
      title: 'Kolkata Chicken Biryani',
      pricePaise: 18000,
      dietaryType: 'NON_VEG',
    }),
  );
  await catalogStore.createMenuItem(
    makeItem({
      itemId: 'item_biryani_soldout',
      outletId: 'out_rudra_active',
      restaurantId: 'rest_rudra_active',
      title: 'Mutton Biryani Special',
      pricePaise: 26000,
      isAvailable: true,
      dailyStockRemaining: 0, // TEST I — zero stock
    }),
  );
  await catalogStore.createMenuItem(
    makeItem({
      itemId: 'item_unavailable',
      outletId: 'out_rudra_active',
      restaurantId: 'rest_rudra_active',
      title: 'Prawn Biryani',
      pricePaise: 24000,
      isAvailable: false, // TEST I — unavailable
    }),
  );
  await catalogStore.createMenuItem(
    makeItem({
      itemId: 'item_biryani_offline',
      outletId: 'out_rudra_offline',
      restaurantId: 'rest_rudra_offline',
      title: 'Offline Biryani',
      pricePaise: 15000,
    }),
  );
  await catalogStore.createMenuItem(
    makeItem({
      itemId: 'item_thali_krishna',
      outletId: 'out_krishna_active',
      restaurantId: 'rest_krishna_active',
      title: 'Hilsa Fish Thali',
      pricePaise: 22000,
      dietaryType: 'NON_VEG',
    }),
  );
  await catalogStore.createMenuItem(
    makeItem({
      itemId: 'item_veg_kali',
      outletId: 'out_kali_active',
      restaurantId: 'rest_kali_active',
      title: 'Satvik Veg Thali',
      pricePaise: 12000,
      dietaryType: 'PURE_VEG',
    }),
  );

  const app = express();
  app.use(express.json());
  app.use('/api/v1', createGeolocationRouter({ geoConfig: config, restaurantStore, catalogStore }));
  app.use(createErrorHandler({ error() {}, warn() {}, info() {}, debug() {} }));

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // TEST A & F & G & L: Region 5 returns ONLY out_rudra_active
    const reg5Res = await fetch(`${baseUrl}/restaurants/available?lat=21.73&lng=88.10575`);
    assert.equal(reg5Res.status, 200);
    const reg5 = await reg5Res.json();
    assert.equal(reg5.data.serviceability.region.regionId, 'region_5_rudranagar_bazar');
    assert.deepEqual(
      reg5.data.restaurants.map((r) => r.outletId),
      ['out_rudra_active'],
    );
    assert.equal(reg5.data.restaurants[0].deliveryFeePaise, 2000);

    // Individual coverage check for out-of-radius active outlet (TEST G)
    const shortCovRes = await fetch(
      `${baseUrl}/restaurants/out_rudra_short_radius/availability?lat=21.73&lng=88.10575`,
    );
    assert.equal(shortCovRes.status, 200);
    const shortCov = await shortCovRes.json();
    assert.equal(shortCov.data.serviceable, false);
    assert.equal(shortCov.data.reason, 'OUTSIDE_DELIVERY_RADIUS');

    // Individual coverage check for offline outlet (TEST F)
    const offlineCovRes = await fetch(
      `${baseUrl}/restaurants/out_rudra_offline/availability?lat=21.73&lng=88.10575`,
    );
    assert.equal(offlineCovRes.status, 200);
    const offlineCov = await offlineCovRes.json();
    assert.equal(offlineCov.data.serviceable, false);
    assert.equal(offlineCov.data.reason, 'OUTLET_NOT_ACTIVE');

    // TEST B: Region 2 returns ONLY out_krishna_active
    const reg2Res = await fetch(`${baseUrl}/restaurants/available?lat=21.777352&lng=88.092519`);
    assert.equal(reg2Res.status, 200);
    const reg2 = await reg2Res.json();
    assert.equal(reg2.data.serviceability.region.regionId, 'region_2_krishnanagar');
    assert.deepEqual(
      reg2.data.restaurants.map((r) => r.outletId),
      ['out_krishna_active'],
    );

    // TEST C: Region 4 returns ONLY out_kali_active
    const reg4Res = await fetch(`${baseUrl}/restaurants/available?lat=21.670843&lng=88.078756`);
    assert.equal(reg4Res.status, 200);
    const reg4 = await reg4Res.json();
    assert.equal(reg4.data.serviceability.region.regionId, 'region_4_kalibazar');
    assert.deepEqual(
      reg4.data.restaurants.map((r) => r.outletId),
      ['out_kali_active'],
    );

    // TEST D: Outside coverage (Kolkata & Bay of Bengal) returns [] + exact message
    const kolRes = await fetch(`${baseUrl}/restaurants/available?lat=22.5806&lng=88.4317`);
    assert.equal(kolRes.status, 200);
    const kol = await kolRes.json();
    assert.equal(kol.data.serviceability.serviceable, false);
    assert.equal(kol.data.serviceability.message, OUT_OF_SERVICE_MESSAGE);
    assert.deepEqual(kol.data.restaurants, []);

    const kolFoodRes = await fetch(`${baseUrl}/food/search?q=biryani&lat=22.5806&lng=88.4317`);
    assert.equal(kolFoodRes.status, 200);
    const kolFood = await kolFoodRes.json();
    assert.equal(kolFood.data.serviceability.message, OUT_OF_SERVICE_MESSAGE);
    assert.deepEqual(kolFood.data.items, []);

    // TEST E & I: Biryani search in Region 5 excludes sold-out, unavailable & offline biryani
    const foodRes = await fetch(`${baseUrl}/food/search?q=biryani&lat=21.73&lng=88.10575`);
    assert.equal(foodRes.status, 200);
    const food = await foodRes.json();
    assert.deepEqual(
      food.data.items.map((i) => i.itemId),
      ['item_biryani_rudra'],
    );

    // Dietary filter on /menu/available in Region 4
    const vegMenuRes = await fetch(
      `${baseUrl}/menu/available?lat=21.670843&lng=88.078756&dietary=PURE_VEG`,
    );
    assert.equal(vegMenuRes.status, 200);
    const vegMenu = await vegMenuRes.json();
    assert.deepEqual(
      vegMenu.data.items.map((i) => i.itemId),
      ['item_veg_kali'],
    );

    // Region serviceability alias returns exact out-of-service message for Kolkata
    const aliasRes = await fetch(`${baseUrl}/regions/serviceability?lat=21.5&lng=88.08`);
    assert.equal(aliasRes.status, 200);
    const alias = await aliasRes.json();
    assert.equal(alias.data.serviceable, false);
    assert.equal(alias.data.message, OUT_OF_SERVICE_MESSAGE);

    // TEST J: Spoofed regionId / serviceable flags in POST /locations/validate are ignored
    const spoofRes = await fetch(`${baseUrl}/locations/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: 22.5806,
        lng: 88.4317,
        regionId: 'region_5_rudranagar_bazar',
        serviceable: true,
      }),
    });
    assert.equal(spoofRes.status, 200);
    const spoof = await spoofRes.json();
    assert.equal(spoof.data.serviceable, false);
    assert.equal(spoof.data.region, null);
    assert.equal(spoof.data.message, OUT_OF_SERVICE_MESSAGE);

    // Malformed numeric limit safely defaults instead of returning NaN/empty
    const nanLimitRes = await fetch(
      `${baseUrl}/restaurants/available?lat=21.73&lng=88.10575&limit=abc`,
    );
    assert.equal(nanLimitRes.status, 200);
    const nanLimit = await nanLimitRes.json();
    assert.equal(nanLimit.data.limit, 20);
    assert.equal(nanLimit.data.restaurants.length, 1);

    // Validation errors for missing coords / invalid dietary
    assert.equal((await fetch(`${baseUrl}/restaurants/available`)).status, 400);
    assert.equal(
      (await fetch(`${baseUrl}/food/search?lat=21.73&lng=88.10575&dietary=UNKNOWN`)).status,
      400,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/locations/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: 'bad', lng: 88.1 }),
        })
      ).status,
      400,
    );

    // TEST H: Valid cart inside Region 5 computes authoritative server totals (ignoring spoofed price)
    const cartOkRes = await fetch(`${baseUrl}/cart/validate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: 21.73,
        lng: 88.10575,
        outletId: 'out_rudra_active',
        regionId: 'region_4_kalibazar',
        serviceable: false,
        items: [{ itemId: 'item_biryani_rudra', quantity: 2, pricePaise: 1 }],
      }),
    });
    assert.equal(cartOkRes.status, 200);
    const cartOk = await cartOkRes.json();
    assert.equal(cartOk.data.valid, true);
    assert.equal(cartOk.data.reason, 'VALID');
    assert.equal(cartOk.data.subtotalPaise, 36000);
    assert.equal(cartOk.data.deliveryFeePaise, 2000);
    assert.equal(cartOk.data.totalPaise, 38000);

    // TEST H: Moving customer address to Region 2 (outside Rudranagar 5 km radius) blocks cart
    const cartMovedRes = await fetch(`${baseUrl}/cart/validate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: 21.777352,
        lng: 88.092519,
        outletId: 'out_rudra_active',
        items: [{ itemId: 'item_biryani_rudra', quantity: 1 }],
      }),
    });
    assert.equal(cartMovedRes.status, 200);
    const cartMoved = await cartMovedRes.json();
    assert.equal(cartMoved.data.valid, false);
    assert.equal(cartMoved.data.reason, 'OUTSIDE_DELIVERY_RADIUS');

    // TEST H: Moving customer address outside Gangasagar returns exact out-of-service message
    const cartOutRes = await fetch(`${baseUrl}/cart/validate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: 22.5806,
        lng: 88.4317,
        outletId: 'out_rudra_active',
        items: [{ itemId: 'item_biryani_rudra', quantity: 1 }],
      }),
    });
    assert.equal(cartOutRes.status, 200);
    const cartOut = await cartOutRes.json();
    assert.equal(cartOut.data.valid, false);
    assert.equal(cartOut.data.reason, 'CUSTOMER_OUT_OF_AREA');
    assert.equal(cartOut.data.message, OUT_OF_SERVICE_MESSAGE);

    // TEST I + single-restaurant rule: unavailable/zero-stock/wrong-restaurant items flagged
    const cartBadItemsRes = await fetch(`${baseUrl}/cart/validate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: 21.73,
        lng: 88.10575,
        outletId: 'out_rudra_active',
        items: [
          { itemId: 'item_biryani_rudra', quantity: 1 },
          { itemId: 'item_biryani_soldout', quantity: 1 },
          { itemId: 'item_unavailable', quantity: 1 },
          { itemId: 'item_veg_kali', quantity: 1 },
        ],
      }),
    });
    assert.equal(cartBadItemsRes.status, 200);
    const cartBadItems = await cartBadItemsRes.json();
    assert.equal(cartBadItems.data.valid, false);
    assert.equal(cartBadItems.data.reason, 'ITEMS_UNAVAILABLE');
    assert.deepEqual(cartBadItems.data.unavailableItemIds, [
      'item_biryani_soldout',
      'item_unavailable',
      'item_veg_kali',
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('✓ All location-based serviceability integration tests passed (CP-06.06).');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
