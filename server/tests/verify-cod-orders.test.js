/**
 * Phase 09 — CP-09.02 Gangasagar COD Order Engine Integration Suite
 */

const assert = require('node:assert/strict');
const { createApp } = require('../dist/app.js');
const { validateEnv } = require('../dist/config/env.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryRbacStore } = require('../dist/modules/rbac/rbac.store.js');
const { InMemoryRestaurantStore } = require('../dist/modules/restaurant/restaurant.store.js');
const { InMemoryCatalogStore } = require('../dist/modules/catalog/catalog.store.js');
const { InMemoryOrderStore } = require('../dist/modules/orders/orders.store.js');
const { OUT_OF_SERVICE_MESSAGE } = require('../dist/modules/geolocation/serviceability.service.js');

console.log('--- Starting Gangasagar COD Order Engine Suite (CP-09.02) ---');

const FULL_DAY_SLOTS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((dayOfWeek) => ({
  dayOfWeek,
  openTime: '00:00',
  closeTime: '23:59',
  isClosed: false,
}));

async function run() {
  const config = validateEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_cod_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-cod-ok',
    JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-cod-ok',
    PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-minimum-32-chars-cod-ok',
  });

  const identityStore = new InMemoryIdentityStore();
  const rbacStore = new InMemoryRbacStore();
  const restaurantStore = new InMemoryRestaurantStore();
  const catalogStore = new InMemoryCatalogStore();
  const orderStore = new InMemoryOrderStore();

  const now = new Date();
  await restaurantStore.upsertOutlet({
    outletId: 'out_cod_rudra',
    restaurantId: 'rest_cod_rudra',
    ownerUserId: 'owner_cod_1',
    brandName: 'Rudranagar Kitchen',
    name: 'Rudranagar Kitchen',
    slug: 'rudranagar-kitchen',
    zoneId: 'SOUTH_KOLKATA',
    wardOrBorough: 'Sagar Block',
    streetAddress: 'Main Road',
    landmark: 'Bazar',
    locality: 'Rudranagar Bazar',
    city: 'Gangasagar',
    postalCode: '743373',
    location: { type: 'Point', coordinates: [88.10575, 21.73] },
    cuisines: ['Bengali', 'Biryani'],
    prepTimeMinutes: 20,
    deliveryRadiusMeters: 4000,
    operatingSlots: FULL_DAY_SLOTS,
    status: 'ACTIVE',
    fssaiLicenseNumber: '12345678901234',
    fssaiExpiresOn: '2028-12-31',
    fssaiVerificationStatus: 'VERIFIED',
    platformInspectionStatus: 'NOT_INSPECTED',
    publishedSafetyScore: null,
    createdAt: now,
    updatedAt: now,
  });

  await catalogStore.createMenuItem({
    itemId: 'item_cod_biryani',
    outletId: 'out_cod_rudra',
    restaurantId: 'rest_cod_rudra',
    categoryId: 'cat_main',
    title: 'Chicken Biryani',
    description: 'Gangasagar house special',
    pricePaise: 18000,
    gstTaxSlab: 'RESTAURANT_5_PCT',
    dietaryType: 'NON_VEG',
    allergens: [],
    allergenDisclosureConfirmed: true,
    imageUrl: null,
    isAvailable: true,
    dailyStockRemaining: 5,
    prepTimeMinutes: 20,
    variants: [],
    addonGroups: [],
    createdByUserId: 'owner_cod_1',
    updatedByUserId: 'owner_cod_1',
    createdAt: now,
    updatedAt: now,
  });

  await catalogStore.createMenuItem({
    itemId: 'item_cod_soldout',
    outletId: 'out_cod_rudra',
    restaurantId: 'rest_cod_rudra',
    categoryId: 'cat_main',
    title: 'Mutton Biryani',
    description: 'Sold out dish',
    pricePaise: 25000,
    gstTaxSlab: 'RESTAURANT_5_PCT',
    dietaryType: 'NON_VEG',
    allergens: [],
    allergenDisclosureConfirmed: true,
    imageUrl: null,
    isAvailable: true,
    dailyStockRemaining: 0,
    prepTimeMinutes: 25,
    variants: [],
    addonGroups: [],
    createdByUserId: 'owner_cod_1',
    updatedByUserId: 'owner_cod_1',
    createdAt: now,
    updatedAt: now,
  });

  await catalogStore.createMenuItem({
    itemId: 'item_cod_custom',
    outletId: 'out_cod_rudra',
    restaurantId: 'rest_cod_rudra',
    categoryId: 'cat_main',
    title: 'Fish Thali',
    description: 'Customizable thali with portion and add-ons',
    pricePaise: 14000,
    gstTaxSlab: 'RESTAURANT_5_PCT',
    dietaryType: 'NON_VEG',
    allergens: ['FISH'],
    allergenDisclosureConfirmed: true,
    imageUrl: null,
    isAvailable: true,
    dailyStockRemaining: 10,
    prepTimeMinutes: 18,
    variants: [
      {
        groupId: 'vg_size',
        name: 'Portion Size',
        required: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          {
            optionId: 'vo_reg',
            label: 'Regular',
            priceDeltaPaise: 0,
            isDefault: true,
            isAvailable: true,
          },
          {
            optionId: 'vo_lrg',
            label: 'Large',
            priceDeltaPaise: 5000,
            isDefault: false,
            isAvailable: true,
          },
        ],
      },
    ],
    addonGroups: [
      {
        groupId: 'ag_extras',
        name: 'Extras',
        minSelections: 0,
        maxSelections: 2,
        options: [
          {
            optionId: 'ao_egg',
            label: 'Boiled Egg',
            pricePaise: 2000,
            dietaryType: 'EGG',
            allergens: ['EGG'],
            isAvailable: true,
          },
          {
            optionId: 'ao_sold',
            label: 'Ilish Slice',
            pricePaise: 9000,
            dietaryType: 'NON_VEG',
            allergens: ['FISH'],
            isAvailable: false,
          },
        ],
      },
    ],
    createdByUserId: 'owner_cod_1',
    updatedByUserId: 'owner_cod_1',
    createdAt: now,
    updatedAt: now,
  });

  const app = createApp({
    config,
    identityStore,
    rbacStore,
    restaurantStore,
    catalogStore,
    orderStore,
  });

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // 1. Unauthenticated COD request rejected with 401
    const unauth = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'cod-unauth-1' },
      body: JSON.stringify({
        outletId: 'out_cod_rudra',
        lat: 21.73,
        lng: 88.10575,
        address: 'Main Road',
        locality: 'Rudranagar Bazar',
        items: [{ itemId: 'item_cod_biryani', quantity: 1 }],
      }),
    });
    assert.equal(unauth.status, 401);

    // Register a real customer
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Sagar Diner',
        email: 'sagar.cod@example.com',
        password: 'StrongPassword#2026',
        acceptTerms: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const reg = await regRes.json();
    const token = reg.data.tokens.accessToken;

    // 2. Valid COD order inside Region 5 (ignoring spoofed pricePaise / regionId / serviceable)
    const validPayload = {
      outletId: 'out_cod_rudra',
      lat: 21.73,
      lng: 88.10575,
      address: 'Near Bus Stand, Rudranagar Bazar',
      locality: 'Rudranagar Bazar',
      items: [{ itemId: 'item_cod_biryani', quantity: 2, pricePaise: 1 }],
      regionId: 'region_4_kalibazar',
      serviceable: false,
      specialInstructions: 'Call on arrival',
    };
    const createRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'cod-key-0001',
      },
      body: JSON.stringify(validPayload),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.data.idempotentReplay, false);
    assert.equal(created.data.paymentAttached, false);
    assert.equal(created.data.order.status, 'CONFIRMED');
    assert.equal(created.data.order.paymentId, null);
    assert.match(created.data.order.deliveryOtp, /^\d{4}$/);
    assert.equal(created.data.order.pricingBreakdown.itemsSubtotalPaise, 36000);
    assert.equal(created.data.order.pricingBreakdown.deliveryFeePaise, 2000);
    assert.equal(created.data.order.pricingBreakdown.totalPayablePaise, 38000);

    // 3. Duplicate Idempotency-Key replays cleanly without creating a second order
    const replayRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'cod-key-0001',
      },
      body: JSON.stringify(validPayload),
    });
    assert.equal(replayRes.status, 200);
    const replay = await replayRes.json();
    assert.equal(replay.data.idempotentReplay, true);
    assert.equal(replay.data.order.orderId, created.data.order.orderId);

    // 4. Customer can read order history and live tracking immediately
    const listRes = await fetch(`${baseUrl}/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.data.orders.length, 1);

    const trackRes = await fetch(`${baseUrl}/orders/${created.data.order.orderId}/tracking`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(trackRes.status, 200);
    const trackBody = await trackRes.json();
    assert.equal(trackBody.data.status, 'CONFIRMED');
    assert.equal(trackBody.data.deliveryOtp, created.data.order.deliveryOtp);

    // 5. Out-of-area address (Kolkata) rejected with exact out-of-service message
    const outRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'cod-key-out-0002',
      },
      body: JSON.stringify({ ...validPayload, lat: 22.5806, lng: 88.4317 }),
    });
    assert.equal(outRes.status, 409);
    const outBody = await outRes.json();
    assert.equal(outBody.error.message, OUT_OF_SERVICE_MESSAGE);

    // 6. Outside restaurant delivery radius (Region 2) rejected
    const farRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'cod-key-far-0003',
      },
      body: JSON.stringify({ ...validPayload, lat: 21.777352, lng: 88.092519 }),
    });
    assert.equal(farRes.status, 409);

    // 7. Zero-stock item rejected
    const soldRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'cod-key-sold-0004',
      },
      body: JSON.stringify({
        ...validPayload,
        items: [{ itemId: 'item_cod_soldout', quantity: 1 }],
      }),
    });
    assert.equal(soldRes.status, 409);

    // 8. Missing required variant rejected on cart validation
    const missingVarRes = await fetch(`${baseUrl}/cart/validate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId: 'out_cod_rudra',
        lat: 21.73,
        lng: 88.10575,
        items: [{ itemId: 'item_cod_custom', quantity: 1 }],
      }),
    });
    assert.equal(missingVarRes.status, 200);
    const missingVar = await missingVarRes.json();
    assert.equal(missingVar.data.valid, false);
    assert.equal(missingVar.data.items[0].reason, 'INVALID_CUSTOMIZATION');

    // 9. Unavailable add-on rejected
    const badAddonRes = await fetch(`${baseUrl}/cart/validate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId: 'out_cod_rudra',
        lat: 21.73,
        lng: 88.10575,
        items: [
          {
            itemId: 'item_cod_custom',
            quantity: 1,
            selectedVariantOptionIds: ['vo_reg'],
            selectedAddonOptionIds: ['ao_sold'],
          },
        ],
      }),
    });
    assert.equal(badAddonRes.status, 200);
    const badAddon = await badAddonRes.json();
    assert.equal(badAddon.data.valid, false);
    assert.equal(badAddon.data.items[0].reason, 'INVALID_CUSTOMIZATION');

    // 10. Valid variant + add-on priced server-side (ignoring spoofed pricePaise) & persisted on COD order
    const customOrderRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'cod-key-custom-0005',
      },
      body: JSON.stringify({
        ...validPayload,
        items: [
          {
            itemId: 'item_cod_custom',
            quantity: 2,
            selectedVariantOptionIds: ['vo_lrg'],
            selectedAddonOptionIds: ['ao_egg'],
            pricePaise: 1,
          },
        ],
      }),
    });
    assert.equal(customOrderRes.status, 201);
    const customOrder = await customOrderRes.json();
    // (14000 base + 5000 Large + 2000 Boiled Egg) * 2 = 42000 + 2000 delivery = 44000
    assert.equal(customOrder.data.order.pricingBreakdown.itemsSubtotalPaise, 42000);
    assert.equal(customOrder.data.order.pricingBreakdown.totalPayablePaise, 44000);
    assert.equal(customOrder.data.order.items[0].selectionSummary, 'Large · + Boiled Egg');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('✓ All Gangasagar COD order engine tests passed (CP-09.02).');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
