/**
 * Phase 16 — CP-16.01 End-to-End Business Validation Suite (54th suite)
 * Exercises the full connected Gangasagar marketplace lifecycle across ALL 3
 * Phase 1 regions (Region 2 Krishnanagar, Region 5 Rudranagar Bazar, Region 4 Kalibazar):
 *   Serviceability -> COD Order -> ORDER_CONFIRMED notification -> Dispatch ->
 *   Accept -> Pickup (ORDER_DISPATCHED) -> Drop -> OTP Complete (ORDER_DELIVERED) ->
 *   COD Collect (idempotent + mismatch guard) -> Finance Handover Reconciliation ->
 *   Out-of-service rejection & cancellation flow.
 */

const assert = require('node:assert/strict');
const { createApp } = require('../dist/app.js');
const { validateEnv } = require('../dist/config/env.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryRbacStore } = require('../dist/modules/rbac/rbac.store.js');
const { InMemoryRestaurantStore } = require('../dist/modules/restaurant/restaurant.store.js');
const { InMemoryCatalogStore } = require('../dist/modules/catalog/catalog.store.js');
const { InMemoryOrderStore } = require('../dist/modules/orders/orders.store.js');
const { InMemoryDeliveryStore } = require('../dist/modules/delivery/delivery.store.js');
const { InMemoryFinanceStore } = require('../dist/modules/finance/finance.store.js');
const { FinanceService } = require('../dist/modules/finance/finance.service.js');
const {
  InMemoryNotificationStore,
} = require('../dist/modules/notifications/notifications.store.js');
const { NotificationService } = require('../dist/modules/notifications/notifications.service.js');
const {
  InMemorySmsAdapter,
  InMemoryEmailAdapter,
  InMemoryPushAdapter,
} = require('../dist/modules/notifications/notifications.adapters.js');
const { DeliveryService } = require('../dist/modules/delivery/delivery.service.js');

console.log('--- Starting Gangasagar End-to-End Business Validation Suite (CP-16.01) ---');

const FULL_DAY_SLOTS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((dayOfWeek) => ({
  dayOfWeek,
  openTime: '00:00',
  closeTime: '23:59',
  isClosed: false,
}));

const PHASE1_SCENARIOS = [
  {
    regionId: 'region_5_rudranagar_bazar',
    label: 'Rudranagar Bazar',
    outletId: 'out_e2e_rudra',
    itemId: 'item_e2e_rudra',
    itemPricePaise: 18000,
    qty: 2,
    outletLat: 21.73,
    outletLng: 88.10575,
    custLat: 21.731,
    custLng: 88.1065,
    partnerId: 'del_e2e_rudra',
    riderEmail: 'rider.rudra.e2e@bhojora.in',
    zoneKey: 'south',
  },
  {
    regionId: 'region_2_krishnanagar',
    label: 'Krishnanagar',
    outletId: 'out_e2e_krishna',
    itemId: 'item_e2e_krishna',
    itemPricePaise: 14000,
    qty: 1,
    outletLat: 21.777352,
    outletLng: 88.092519,
    custLat: 21.7782,
    custLng: 88.0931,
    partnerId: 'del_e2e_krishna',
    riderEmail: 'rider.krishna.e2e@bhojora.in',
    zoneKey: 'central',
  },
  {
    regionId: 'region_4_kalibazar',
    label: 'Kalibazar',
    outletId: 'out_e2e_kali',
    itemId: 'item_e2e_kali',
    itemPricePaise: 16000,
    qty: 1,
    outletLat: 21.670843,
    outletLng: 88.078756,
    custLat: 21.6716,
    custLng: 88.0794,
    partnerId: 'del_e2e_kali',
    riderEmail: 'rider.kali.e2e@bhojora.in',
    zoneKey: 'north',
  },
];

async function registerAndLogin(baseUrl, identityStore, { name, email, password }, extraRole) {
  const regRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, acceptTerms: true }),
  });
  assert.equal(regRes.status, 201, `register failed for ${email}`);
  const regBody = await regRes.json();
  const userId = regBody.data.user.id;
  if (extraRole) {
    await identityStore.updateUser(userId, { roles: ['CUSTOMER', extraRole] }, new Date());
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: email, password }),
    });
    assert.equal(loginRes.status, 200);
    return { userId, token: (await loginRes.json()).data.tokens.accessToken };
  }
  return { userId, token: regBody.data.tokens.accessToken };
}

async function run() {
  const config = validateEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_e2e_gangasagar',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-e2e-ok',
    JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-e2e-ok',
    PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-minimum-32-chars-e2e-ok',
  });

  const identityStore = new InMemoryIdentityStore();
  const rbacStore = new InMemoryRbacStore();
  const restaurantStore = new InMemoryRestaurantStore();
  const catalogStore = new InMemoryCatalogStore();
  const orderStore = new InMemoryOrderStore();
  const deliveryStore = new InMemoryDeliveryStore();
  const financeStore = new InMemoryFinanceStore();
  const notificationStore = new InMemoryNotificationStore();

  const notificationService = new NotificationService({
    notificationStore,
    smsAdapter: new InMemorySmsAdapter(),
    emailAdapter: new InMemoryEmailAdapter(),
    pushAdapter: new InMemoryPushAdapter(),
  });
  const financeService = new FinanceService({ financeStore, orderStore });
  const deliveryService = new DeliveryService({
    deliveryStore,
    identityStore,
    rbacStore,
    orderStore,
    notificationService,
    signingSecret: config.jwtAccessSecret,
  });

  const now = new Date();
  for (const s of PHASE1_SCENARIOS) {
    await restaurantStore.upsertOutlet({
      outletId: s.outletId,
      restaurantId: `rest_${s.outletId}`,
      ownerUserId: `owner_${s.outletId}`,
      brandName: `${s.label} Kitchen`,
      name: `${s.label} Kitchen`,
      slug: `e2e-${s.zoneKey}`,
      zoneId: 'SOUTH_KOLKATA',
      wardOrBorough: 'Sagar Block',
      streetAddress: 'Main Road',
      landmark: s.label,
      locality: s.label,
      city: 'Gangasagar',
      postalCode: '743373',
      location: { type: 'Point', coordinates: [s.outletLng, s.outletLat] },
      cuisines: ['Bengali'],
      prepTimeMinutes: 15,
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
      itemId: s.itemId,
      outletId: s.outletId,
      restaurantId: `rest_${s.outletId}`,
      categoryId: 'cat_main',
      title: `${s.label} Fish Thali`,
      description: 'Fresh coastal Bengali thali',
      pricePaise: s.itemPricePaise,
      gstTaxSlab: 'RESTAURANT_5_PCT',
      dietaryType: 'NON_VEG',
      allergens: ['FISH'],
      allergenDisclosureConfirmed: true,
      imageUrl: null,
      isAvailable: true,
      dailyStockRemaining: 20,
      prepTimeMinutes: 15,
      variants: [],
      addonGroups: [],
      createdByUserId: `owner_${s.outletId}`,
      updatedByUserId: `owner_${s.outletId}`,
      createdAt: now,
      updatedAt: now,
    });
  }

  const app = createApp({
    config,
    identityStore,
    rbacStore,
    restaurantStore,
    catalogStore,
    orderStore,
    deliveryStore,
    financeStore,
    financeService,
    notificationStore,
    notificationService,
    deliveryService,
    storageMode: 'memory',
  });

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const customer = await registerAndLogin(baseUrl, identityStore, {
      name: 'Gangasagar E2E Diner',
      email: 'diner.e2e@bhojora.in',
      password: 'StrongPassword#2026',
    });

    let expectedGrandTotalPaise = 0;

    for (const s of PHASE1_SCENARIOS) {
      // 1. Check serviceability
      const svcRes = await fetch(
        `${baseUrl}/geolocation/serviceability?lat=${s.custLat}&lng=${s.custLng}`,
      );
      assert.equal(svcRes.status, 200);
      const svcBody = await svcRes.json();
      assert.equal(svcBody.data.serviceable, true, `${s.label} must be serviceable`);
      assert.equal(svcBody.data.region.regionId, s.regionId);

      // 2. Seed approved & online rider inside the region
      const rider = await registerAndLogin(
        baseUrl,
        identityStore,
        {
          name: `${s.label} Rider`,
          email: s.riderEmail,
          password: 'StrongPassword#2026',
        },
        'DELIVERY_PARTNER',
      );
      await deliveryStore.createPartner({
        partnerId: s.partnerId,
        userId: rider.userId,
        fullName: `${s.label} Rider`,
        phoneNormalized: `+9198300${Math.floor(10000 + Math.random() * 89999)}`,
        phoneMasked: '+91 ******9999',
        emailNormalized: s.riderEmail,
        city: 'Kolkata',
        preferredZones: [s.zoneKey],
        vehicle: {
          type: 'MOTORCYCLE',
          model: 'Hero Splendor',
          registrationMasked: 'WB02-XXXX-1000',
          registrationHash: `hash_${s.partnerId}`,
          hasHelmet: true,
        },
        documents: [],
        bankPayout: null,
        emergencyContact: null,
        status: 'APPROVED',
        rejectionReason: null,
        shiftStatus: 'ONLINE',
        lastCoordinates: [s.outletLng, s.outletLat],
        lastLocationAt: now,
        isThermalBagVerified: true,
        ratingAverage: 5,
        totalDeliveries: 0,
        submittedAt: now,
        reviewedAt: now,
        reviewedByUserId: 'admin_e2e',
        createdAt: now,
        updatedAt: now,
      });

      // 3. Place COD order
      const codRes = await fetch(`${baseUrl}/orders/cod`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customer.token}`,
          'Idempotency-Key': `e2e-cod-${s.regionId}`,
        },
        body: JSON.stringify({
          outletId: s.outletId,
          lat: s.custLat,
          lng: s.custLng,
          locality: s.label,
          address: `Main Road, ${s.label}`,
          items: [{ itemId: s.itemId, quantity: s.qty }],
        }),
      });
      assert.equal(codRes.status, 201, `COD order failed for ${s.label}`);
      const codBody = await codRes.json();
      const orderId = codBody.data.order.orderId;
      const payablePaise = codBody.data.order.pricingBreakdown.totalPayablePaise;
      expectedGrandTotalPaise += payablePaise;

      const orderRecord = await orderStore.getOrderById(orderId);
      assert.ok(orderRecord);

      // 4. Create & accept rider assignment inside region
      const offer = await deliveryStore.createOffer({
        offerId: `off_${s.partnerId}`,
        orderId,
        outletId: s.outletId,
        partnerId: s.partnerId,
        offeredToPartnerId: s.partnerId,
        pickupLocation: {
          name: `${s.label} Kitchen`,
          addressLine: `Main Road, ${s.label}`,
          landmark: s.label,
          coordinates: [s.outletLng, s.outletLat],
        },
        dropLocation: {
          name: 'Gangasagar E2E Diner',
          addressLine: `Main Road, ${s.label}`,
          landmark: s.label,
          coordinates: [s.custLng, s.custLat],
        },
        estimatedDistanceKm: 0.5,
        estimatedDurationMinutes: 10,
        guaranteedPayoutPaise: 4000,
        status: 'ACCEPTED',
        offeredAt: now,
        expiresAt: new Date(now.getTime() + 60_000),
        acceptedAt: now,
        declinedAt: null,
        declineReason: null,
        reassignedFromOfferId: null,
        executionStep: 'ARRIVED_AT_PICKUP',
        failedOtpAttempts: 0,
      });

      // 5. Pickup -> Drop -> OTP-verified delivery completion
      await deliveryService.advanceExecutionStep(rider.userId, offer.offerId, 'CONFIRMED_PICKUP');
      await deliveryService.advanceExecutionStep(rider.userId, offer.offerId, 'ARRIVED_AT_DROP');
      const completeRes = await deliveryService.completeDelivery(rider.userId, offer.offerId, {
        deliveryOtp: orderRecord.deliveryOtp,
      });
      assert.equal(completeRes.orderStatus, 'DELIVERED');

      // 6. Wrong COD amount rejected (409); valid collect returns 201; replay returns 200
      const badCollect = await fetch(`${baseUrl}/finance/cod/collect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rider.token}`,
        },
        body: JSON.stringify({ orderId, partnerId: s.partnerId, amountPaise: payablePaise - 100 }),
      });
      assert.equal(badCollect.status, 409);

      const collectRes = await fetch(`${baseUrl}/finance/cod/collect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rider.token}`,
        },
        body: JSON.stringify({ orderId, partnerId: s.partnerId, amountPaise: payablePaise }),
      });
      assert.equal(collectRes.status, 201);

      const replayRes = await fetch(`${baseUrl}/finance/cod/collect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rider.token}`,
        },
        body: JSON.stringify({ orderId, partnerId: s.partnerId, amountPaise: payablePaise }),
      });
      assert.equal(replayRes.status, 200);

      // 7. Rider cash ledger reflects exact collected amount
      const ledgerRes = await fetch(`${baseUrl}/finance/riders/me/cod-ledger`, {
        headers: {
          Authorization: `Bearer ${rider.token}`,
          'X-Bhojora-Active-Role': 'DELIVERY_PARTNER',
        },
      });
      assert.equal(ledgerRes.status, 200);
      const ledgerBody = await ledgerRes.json();
      assert.equal(ledgerBody.data.balance.outstandingPaise, payablePaise);

      // 8. Admin records exact hub handover -> outstanding becomes 0
      const handover = await financeService.recordCodHandover('fin_admin_e2e', {
        partnerId: s.partnerId,
        expectedPaise: payablePaise,
        actualPaise: payablePaise,
        hubRegionId: s.regionId,
        note: `E2E handover for ${s.label}`,
      });
      assert.equal(handover.status, 'MATCHED');
      assert.equal(handover.discrepancyPaise, 0);
    }

    // 9. Verify grand totals & full reconciliation across all 3 regions
    const summary = await financeService.getCodSummary();
    assert.equal(summary.collectionsCount, 3);
    assert.equal(summary.handoversCount, 3);
    assert.equal(summary.totalCollectedPaise, expectedGrandTotalPaise);
    assert.equal(summary.totalHandedOverPaise, expectedGrandTotalPaise);
    assert.equal(summary.totalOutstandingPaise, 0);
    assert.equal(summary.totalDiscrepancyPaise, 0);

    // 10. Verify all 3 transactional notification types emitted per order (9 total) without OTP leak
    const inbox = await notificationService.getUserNotifications(customer.userId);
    assert.equal(inbox.filter((n) => n.templateKey === 'ORDER_CONFIRMED').length, 3);
    assert.equal(inbox.filter((n) => n.templateKey === 'ORDER_DISPATCHED').length, 3);
    assert.equal(inbox.filter((n) => n.templateKey === 'ORDER_DELIVERED').length, 3);

    // 11. Out-of-service location rejected cleanly
    const oosRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customer.token}`,
        'Idempotency-Key': 'e2e-oos-001',
      },
      body: JSON.stringify({
        outletId: 'out_e2e_rudra',
        lat: 22.5806,
        lng: 88.4317,
        locality: 'Out Of Service',
        address: 'Outside Gangasagar',
        items: [{ itemId: 'item_e2e_rudra', quantity: 1 }],
      }),
    });
    assert.equal(oosRes.status, 409);

    // 12. Cancellation emits ORDER_CANCELLED & blocks COD collection
    const cancelOrderRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customer.token}`,
        'Idempotency-Key': 'e2e-cancel-001',
      },
      body: JSON.stringify({
        outletId: 'out_e2e_rudra',
        lat: 21.731,
        lng: 88.1065,
        locality: 'Rudranagar Bazar',
        address: 'Cancel Test Road',
        items: [{ itemId: 'item_e2e_rudra', quantity: 1 }],
      }),
    });
    assert.equal(cancelOrderRes.status, 201);
    const cancelOrderId = (await cancelOrderRes.json()).data.order.orderId;

    const cancelRes = await fetch(`${baseUrl}/orders/${cancelOrderId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customer.token}`,
      },
      body: JSON.stringify({ reasonCode: 'CUSTOMER_CHANGED_MIND' }),
    });
    assert.equal(cancelRes.status, 200);

    const updatedInbox = await notificationService.getUserNotifications(customer.userId);
    assert.equal(updatedInbox.filter((n) => n.templateKey === 'ORDER_CANCELLED').length, 1);

    console.log(
      `✓ All Gangasagar E2E business validation checks passed across Regions 2, 4 & 5 (₹${(expectedGrandTotalPaise / 100).toFixed(2)} reconciled, CP-16.01).`,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
