/**
 * Phase 07 — CP-07.GAP-3 Restaurant Role & Cross-Tenant Data-Isolation Suite
 * Verifies Gangasagar Phase 1 outlet isolation (region_5_rudranagar_bazar vs
 * region_2_krishnanagar), customer denial, admin-only finance boundary, and
 * strict menu PATCH / unsafe imageUrl validation.
 */

const assert = require('node:assert/strict');
const { createApp } = require('../dist/app.js');
const { validateEnv } = require('../dist/config/env.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryRbacStore } = require('../dist/modules/rbac/rbac.store.js');
const { InMemoryRestaurantStore } = require('../dist/modules/restaurant/restaurant.store.js');
const { InMemoryCatalogStore } = require('../dist/modules/catalog/catalog.store.js');
const { InMemoryAnalyticsStore } = require('../dist/modules/analytics/analytics.store.js');

console.log('--- Starting Restaurant Role & Cross-Tenant Isolation Suite (CP-07.GAP-3) ---');

const FULL_DAY_SLOTS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((dayOfWeek) => ({
  dayOfWeek,
  openTime: '08:00',
  closeTime: '22:00',
  isClosed: false,
}));

async function registerAndPromote(baseUrl, identityStore, input, extraRole) {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name,
      email: input.email,
      password: input.password,
      acceptTerms: true,
    }),
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  const userId = body.data.user.id;
  if (extraRole) {
    await identityStore.updateUser(userId, { roles: ['CUSTOMER', extraRole] }, new Date());
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: input.email, password: input.password }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    return { userId, token: loginBody.data.tokens.accessToken };
  }
  return { userId, token: body.data.tokens.accessToken };
}

async function run() {
  const config = validateEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_rest_iso_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-rest-iso',
    JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-rest-iso',
    PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-minimum-32-chars-rest-iso',
  });

  const identityStore = new InMemoryIdentityStore();
  const rbacStore = new InMemoryRbacStore();
  const restaurantStore = new InMemoryRestaurantStore();
  const catalogStore = new InMemoryCatalogStore();
  const analyticsStore = new InMemoryAnalyticsStore();

  const app = createApp({
    config,
    identityStore,
    rbacStore,
    restaurantStore,
    catalogStore,
    analyticsStore,
  });

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const now = new Date();
    const ownerA = await registerAndPromote(
      baseUrl,
      identityStore,
      {
        name: 'Rudranagar Owner',
        email: 'owner.rudra@example.com',
        password: 'StrongPassword#2026',
      },
      'RESTAURANT_OWNER',
    );
    const ownerB = await registerAndPromote(
      baseUrl,
      identityStore,
      {
        name: 'Krishnanagar Owner',
        email: 'owner.krishna@example.com',
        password: 'StrongPassword#2026',
      },
      'RESTAURANT_OWNER',
    );
    const customer = await registerAndPromote(baseUrl, identityStore, {
      name: 'Gangasagar Customer',
      email: 'cust.iso@example.com',
      password: 'StrongPassword#2026',
    });

    await restaurantStore.upsertOutlet({
      outletId: 'out_iso_rudra',
      restaurantId: 'rest_iso_rudra',
      ownerUserId: ownerA.userId,
      brandName: 'Rudranagar Spice Kitchen',
      name: 'Rudranagar Spice Kitchen',
      slug: 'rudranagar-spice-kitchen',
      zoneId: 'SOUTH_KOLKATA',
      wardOrBorough: 'Sagar Block',
      streetAddress: 'Bazar Road',
      landmark: 'Rudranagar Stand',
      locality: 'Rudranagar Bazar',
      city: 'Gangasagar',
      postalCode: '743373',
      location: { type: 'Point', coordinates: [88.10575, 21.73] },
      cuisines: ['Bengali'],
      prepTimeMinutes: 20,
      deliveryRadiusMeters: 5000,
      operatingSlots: FULL_DAY_SLOTS,
      status: 'ACTIVE',
      fssaiLicenseNumber: '11111111111111',
      fssaiExpiresOn: '2028-12-31',
      fssaiVerificationStatus: 'VERIFIED',
      platformInspectionStatus: 'NOT_INSPECTED',
      publishedSafetyScore: null,
      createdAt: now,
      updatedAt: now,
    });
    await restaurantStore.upsertOutlet({
      outletId: 'out_iso_krishna',
      restaurantId: 'rest_iso_krishna',
      ownerUserId: ownerB.userId,
      brandName: 'Krishnanagar Coastal Meals',
      name: 'Krishnanagar Coastal Meals',
      slug: 'krishnanagar-coastal-meals',
      zoneId: 'SOUTH_KOLKATA',
      wardOrBorough: 'Sagar Block',
      streetAddress: 'Mandirtala Link',
      landmark: 'Krishnanagar More',
      locality: 'Krishnanagar',
      city: 'Gangasagar',
      postalCode: '743373',
      location: { type: 'Point', coordinates: [88.092519, 21.777352] },
      cuisines: ['Seafood'],
      prepTimeMinutes: 25,
      deliveryRadiusMeters: 5000,
      operatingSlots: FULL_DAY_SLOTS,
      status: 'ACTIVE',
      fssaiLicenseNumber: '22222222222222',
      fssaiExpiresOn: '2028-12-31',
      fssaiVerificationStatus: 'VERIFIED',
      platformInspectionStatus: 'NOT_INSPECTED',
      publishedSafetyScore: null,
      createdAt: now,
      updatedAt: now,
    });

    await rbacStore.upsertMembership({
      userId: ownerA.userId,
      restaurantId: 'rest_iso_rudra',
      outletId: 'out_iso_rudra',
      role: 'RESTAURANT_OWNER',
      status: 'ACTIVE',
      grantedByUserId: 'system_seed',
      now,
    });
    await rbacStore.upsertMembership({
      userId: ownerB.userId,
      restaurantId: 'rest_iso_krishna',
      outletId: 'out_iso_krishna',
      role: 'RESTAURANT_OWNER',
      status: 'ACTIVE',
      grantedByUserId: 'system_seed',
      now,
    });

    const ownerAHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerA.token}`,
      'X-Bhojora-Active-Role': 'RESTAURANT_OWNER',
    };
    const ownerBHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerB.token}`,
      'X-Bhojora-Active-Role': 'RESTAURANT_OWNER',
    };
    const customerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customer.token}`,
    };

    // 1. Unauthenticated requests blocked with 401
    assert.equal((await fetch(`${baseUrl}/restaurant/outlets/out_iso_rudra/menu`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/analytics/restaurant/out_iso_rudra`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/restaurant/menu/items`, { method: 'POST', body: '{}' })).status,
      401,
    );

    // 2. Customer blocked from partner menu & analytics endpoints (403)
    assert.equal(
      (
        await fetch(`${baseUrl}/restaurant/outlets/out_iso_rudra/menu`, {
          headers: customerHeaders,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/analytics/restaurant/out_iso_rudra`, {
          headers: customerHeaders,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/restaurant/menu/categories`, {
          method: 'POST',
          headers: customerHeaders,
          body: JSON.stringify({ outletId: 'out_iso_rudra', name: 'Hacked' }),
        })
      ).status,
      403,
    );

    // 3. Owner A creates category & dish on own outlet (out_iso_rudra) + checks Gangasagar analytics fallback
    const catARes = await fetch(`${baseUrl}/restaurant/menu/categories`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: JSON.stringify({ outletId: 'out_iso_rudra', name: 'Thalis', sortOrder: 1 }),
    });
    assert.equal(catARes.status, 201);
    const catA = (await catARes.json()).data.category;

    const itemARes = await fetch(`${baseUrl}/restaurant/menu/items`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: JSON.stringify({
        outletId: 'out_iso_rudra',
        categoryId: catA.categoryId,
        title: 'Veg Thali',
        description: 'Seasonal Bengali thali',
        pricePaise: 12000,
        gstTaxSlab: 'RESTAURANT_5_PCT',
        dietaryType: 'PURE_VEG',
        allergens: [],
        allergenDisclosureConfirmed: true,
        imageUrl: null,
      }),
    });
    assert.equal(itemARes.status, 201);
    const itemA = (await itemARes.json()).data.item;

    // Owner B creates dish on own outlet (out_iso_krishna)
    const catBRes = await fetch(`${baseUrl}/restaurant/menu/categories`, {
      method: 'POST',
      headers: ownerBHeaders,
      body: JSON.stringify({ outletId: 'out_iso_krishna', name: 'Fish Curry', sortOrder: 1 }),
    });
    assert.equal(catBRes.status, 201);
    const catB = (await catBRes.json()).data.category;

    const itemBRes = await fetch(`${baseUrl}/restaurant/menu/items`, {
      method: 'POST',
      headers: ownerBHeaders,
      body: JSON.stringify({
        outletId: 'out_iso_krishna',
        categoryId: catB.categoryId,
        title: 'Pabda Jhol',
        description: 'Coastal specialty',
        pricePaise: 22000,
        gstTaxSlab: 'RESTAURANT_5_PCT',
        dietaryType: 'NON_VEG',
        allergens: ['FISH'],
        allergenDisclosureConfirmed: true,
        imageUrl: null,
      }),
    });
    assert.equal(itemBRes.status, 201);
    const itemB = (await itemBRes.json()).data.item;

    const analyticsARes = await fetch(
      `${baseUrl}/analytics/restaurant/out_iso_rudra?timeframe=LAST_30_DAYS`,
      { headers: ownerAHeaders },
    );
    assert.equal(analyticsARes.status, 200);
    const analyticsA = (await analyticsARes.json()).data;
    assert.equal(analyticsA.outletName, 'Gangasagar Kitchen Outlet');
    assert.equal(analyticsA.orderCount, 0);

    // 4. Cross-tenant isolation: Owner A blocked from Owner B's outlet/menu/analytics
    assert.equal(
      (
        await fetch(`${baseUrl}/restaurant/outlets/out_iso_krishna/menu`, {
          headers: ownerAHeaders,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/analytics/restaurant/out_iso_krishna`, {
          headers: ownerAHeaders,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/restaurant/menu/categories`, {
          method: 'POST',
          headers: ownerAHeaders,
          body: JSON.stringify({ outletId: 'out_iso_krishna', name: 'Injected' }),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/restaurant/menu/items/${itemB.itemId}`, {
          method: 'PATCH',
          headers: ownerAHeaders,
          body: JSON.stringify({ pricePaise: 100 }),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/restaurant/menu/items/${itemB.itemId}/availability`, {
          method: 'PATCH',
          headers: ownerAHeaders,
          body: JSON.stringify({ isAvailable: false, reason: 'Cross tenant attack' }),
        })
      ).status,
      403,
    );

    // 5. Admin-only finance boundary stays closed to RESTAURANT_OWNER
    assert.equal(
      (await fetch(`${baseUrl}/finance/settlement-batches`, { headers: ownerAHeaders })).status,
      403,
    );

    // 6. Owner A PATCH updates own dish price, hosted https imageUrl & multi-option variants/add-ons
    const patchOk = await fetch(`${baseUrl}/restaurant/menu/items/${itemA.itemId}`, {
      method: 'PATCH',
      headers: ownerAHeaders,
      body: JSON.stringify({
        pricePaise: 14000,
        imageUrl: 'https://cdn.bhojora.example/dishes/veg-thali.jpg',
        variants: [
          {
            name: 'Portion Size',
            required: true,
            minSelections: 1,
            maxSelections: 1,
            options: [
              { label: 'Regular', priceDeltaPaise: 0, isDefault: true, isAvailable: true },
              { label: 'Deluxe', priceDeltaPaise: 4000, isDefault: false, isAvailable: true },
            ],
          },
        ],
        addonGroups: [
          {
            name: 'Extras',
            minSelections: 0,
            maxSelections: 2,
            options: [
              {
                label: 'Papad',
                pricePaise: 1500,
                dietaryType: 'PURE_VEG',
                allergens: [],
                isAvailable: true,
              },
              {
                label: 'Mishti Doi',
                pricePaise: 3500,
                dietaryType: 'PURE_VEG',
                allergens: ['DAIRY'],
                isAvailable: true,
              },
            ],
          },
        ],
      }),
    });
    assert.equal(patchOk.status, 200);
    const patched = (await patchOk.json()).data.item;
    assert.equal(patched.pricePaise, 14000);
    assert.equal(patched.variants[0].options.length, 2);
    assert.equal(patched.addonGroups[0].options.length, 2);

    // Unsafe imageUrl rejected with 400
    const badImg1 = await fetch(`${baseUrl}/restaurant/menu/items/${itemA.itemId}`, {
      method: 'PATCH',
      headers: ownerAHeaders,
      body: JSON.stringify({ imageUrl: 'https://cdn.bhojora.example/private/compliance/doc.pdf' }),
    });
    assert.equal(badImg1.status, 400);

    const badImg2 = await fetch(`${baseUrl}/restaurant/menu/items/${itemA.itemId}`, {
      method: 'PATCH',
      headers: ownerAHeaders,
      body: JSON.stringify({ imageUrl: 'http://insecure.example/dish.jpg' }),
    });
    assert.equal(badImg2.status, 400);

    // 7. RBAC audit log captured denied cross-tenant access attempts
    const logs = await rbacStore.listAuditLogs(50);
    assert.ok(logs.length >= 1, 'Expected at least one RBAC audit log entry');

    console.log('✓ All restaurant role & cross-tenant isolation tests passed (CP-07.GAP-3).');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
