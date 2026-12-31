/**
 * Phase 13 — CP-13.02 / CP-13.03 Transactional Notification Triggers Suite
 * Verifies automatic, idempotent, non-blocking IN_APP notifications from
 * OrderService (ORDER_CONFIRMED, ORDER_CANCELLED) and DeliveryService
 * (ORDER_DISPATCHED, ORDER_DELIVERED) with zero OTP leakage.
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
const { OrderService } = require('../dist/modules/orders/orders.service.js');
const { CartService } = require('../dist/modules/cart/cart.service.js');
const { PricingService } = require('../dist/modules/pricing/pricing.service.js');
const { InMemoryCartStore } = require('../dist/modules/cart/cart.store.js');
const { createLogger } = require('../dist/config/logger.js');

console.log('--- Starting Notification Triggers Suite (CP-13.03) ---');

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
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_notif_triggers',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-notif-ok',
    JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-notif-ok',
    PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-minimum-32-chars-notif-ok',
  });

  const identityStore = new InMemoryIdentityStore();
  const rbacStore = new InMemoryRbacStore();
  const restaurantStore = new InMemoryRestaurantStore();
  const catalogStore = new InMemoryCatalogStore();
  const orderStore = new InMemoryOrderStore();
  const deliveryStore = new InMemoryDeliveryStore();
  const notificationStore = new InMemoryNotificationStore();
  const notificationService = new NotificationService({
    notificationStore,
    smsAdapter: new InMemorySmsAdapter(),
    emailAdapter: new InMemoryEmailAdapter(),
    pushAdapter: new InMemoryPushAdapter(),
  });
  const deliveryService = new DeliveryService({
    deliveryStore,
    identityStore,
    rbacStore,
    orderStore,
    notificationService,
    signingSecret: config.jwtAccessSecret,
  });

  const now = new Date();
  await restaurantStore.upsertOutlet({
    outletId: 'out_notif_rudra',
    restaurantId: 'rest_notif_rudra',
    ownerUserId: 'owner_notif_1',
    brandName: 'Rudranagar Kitchen',
    name: 'Rudranagar Kitchen',
    slug: 'rudranagar-kitchen-notif',
    zoneId: 'SOUTH_KOLKATA',
    wardOrBorough: 'Sagar Block',
    streetAddress: 'Main Road',
    landmark: 'Bazar',
    locality: 'Rudranagar Bazar',
    city: 'Gangasagar',
    postalCode: '743373',
    location: { type: 'Point', coordinates: [88.10575, 21.73] },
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
    itemId: 'item_notif_thali',
    outletId: 'out_notif_rudra',
    restaurantId: 'rest_notif_rudra',
    categoryId: 'cat_main',
    title: 'Bengali Thali',
    description: 'Steamed rice, dal, fish curry',
    pricePaise: 15000,
    gstTaxSlab: 'RESTAURANT_5_PCT',
    dietaryType: 'NON_VEG',
    allergens: [],
    allergenDisclosureConfirmed: true,
    imageUrl: null,
    isAvailable: true,
    dailyStockRemaining: 10,
    prepTimeMinutes: 15,
    variants: [],
    addonGroups: [],
    createdByUserId: 'owner_notif_1',
    updatedByUserId: 'owner_notif_1',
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
    deliveryStore,
    notificationStore,
    notificationService,
    deliveryService,
    storageMode: 'memory',
  });

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // 1. Register customer & place COD order -> ORDER_CONFIRMED notification
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Gangasagar Customer',
        email: 'notif.customer@bhojora.in',
        password: 'StrongPassword#2026',
        acceptTerms: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    const token = regBody.data.tokens.accessToken;
    const customerId = regBody.data.user.userId ?? regBody.data.user.id;

    const codPayload = {
      outletId: 'out_notif_rudra',
      lat: 21.7305,
      lng: 88.106,
      locality: 'Rudranagar Bazar',
      address: 'Near Sagar Rural Hospital',
      items: [{ itemId: 'item_notif_thali', quantity: 2 }],
    };

    const codRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'idem-notif-cod-001',
      },
      body: JSON.stringify(codPayload),
    });
    assert.equal(codRes.status, 201);
    const codBody = await codRes.json();
    const orderId = codBody.data.order.orderId;
    const orderRecord = await orderStore.getOrderById(orderId);
    assert.ok(orderRecord);

    // Replay with same Idempotency-Key should not duplicate ORDER_CONFIRMED
    const replayRes = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'idem-notif-cod-001',
      },
      body: JSON.stringify(codPayload),
    });
    assert.equal(replayRes.status, 200);

    let inbox = await notificationService.getUserNotifications(customerId);
    assert.equal(inbox.filter((n) => n.templateKey === 'ORDER_CONFIRMED').length, 1);

    // 2. Seed rider & active assignment -> pickup (ORDER_DISPATCHED) -> complete (ORDER_DELIVERED)
    await deliveryStore.createPartner({
      partnerId: 'del_notif_01',
      userId: 'usr_rider_notif_01',
      fullName: 'Sagar Rider One',
      phoneMasked: '+91 98300 *****',
      email: 'rider.notif@bhojora.in',
      city: 'Kolkata',
      preferredZones: ['south'],
      vehicle: {
        vehicleType: 'MOTORCYCLE',
        model: 'Hero Splendor',
        registrationNumberMasked: 'WB02-XXXX-1010',
      },
      status: 'APPROVED',
      shiftStatus: 'ON_DELIVERY',
      documents: [],
      bankPayout: null,
      emergencyContact: null,
      rejectionReason: null,
      rating: 4.9,
      totalDeliveries: 3,
      currentLocation: { type: 'Point', coordinates: [88.1058, 21.7301] },
      submittedAt: now,
      reviewedAt: now,
      approvedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await deliveryStore.createOffer({
      offerId: 'asgn_notif_01',
      orderId,
      outletId: 'out_notif_rudra',
      partnerId: 'del_notif_01',
      offeredToPartnerId: 'del_notif_01',
      status: 'ACCEPTED',
      pickupLocation: {
        name: 'Rudranagar Kitchen',
        addressLine: 'Main Road, Rudranagar Bazar',
        landmark: 'Bazar',
        coordinates: [88.10575, 21.73],
      },
      dropLocation: {
        name: 'Gangasagar Customer',
        addressLine: 'Near Sagar Rural Hospital',
        landmark: 'Rural Hospital',
        coordinates: [88.106, 21.7305],
      },
      estimatedDistanceKm: 0.6,
      estimatedDurationMinutes: 12,
      guaranteedPayoutPaise: 4500,
      offeredAt: now,
      expiresAt: new Date(now.getTime() + 60_000),
      acceptedAt: now,
      declinedAt: null,
      declineReason: null,
      reassignedFromOfferId: null,
      executionStep: 'ARRIVED_AT_PICKUP',
      arrivedAtPickupAt: now,
      pickupConfirmedAt: null,
      arrivedAtDropAt: null,
      completedAt: null,
      failedOtpAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    await deliveryService.advanceExecutionStep(
      'usr_rider_notif_01',
      'asgn_notif_01',
      'CONFIRMED_PICKUP',
    );
    await deliveryService.advanceExecutionStep(
      'usr_rider_notif_01',
      'asgn_notif_01',
      'ARRIVED_AT_DROP',
    );
    await deliveryService.completeDelivery('usr_rider_notif_01', 'asgn_notif_01', {
      deliveryOtp: orderRecord.deliveryOtp,
    });

    inbox = await notificationService.getUserNotifications(customerId);
    const dispatched = inbox.filter((n) => n.templateKey === 'ORDER_DISPATCHED');
    const delivered = inbox.filter((n) => n.templateKey === 'ORDER_DELIVERED');
    assert.equal(dispatched.length, 1);
    assert.match(dispatched[0].body, /Sagar Rider One/);
    assert.equal(delivered.length, 1);
    assert.ok(!delivered[0].body.includes(orderRecord.deliveryOtp), 'OTP must never leak');

    // 3. Place a second COD order and cancel it -> ORDER_CANCELLED notification
    const codRes2 = await fetch(`${baseUrl}/orders/cod`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'idem-notif-cod-002',
      },
      body: JSON.stringify(codPayload),
    });
    assert.equal(codRes2.status, 201);
    const orderId2 = (await codRes2.json()).data.order.orderId;

    const cancelRes = await fetch(`${baseUrl}/orders/${orderId2}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reasonCode: 'CUSTOMER_CHANGED_MIND' }),
    });
    assert.equal(cancelRes.status, 200);

    inbox = await notificationService.getUserNotifications(customerId);
    assert.equal(inbox.filter((n) => n.templateKey === 'ORDER_CANCELLED').length, 1);

    // 4. Non-blocking isolation: throwing notificationService must NOT fail COD order creation
    const failingOrderService = new OrderService({
      orderStore,
      pricingService: new PricingService({
        catalogStore,
        restaurantStore,
      }),
      cartService: new CartService({
        cartStore: new InMemoryCartStore(),
        catalogStore,
        restaurantStore,
      }),
      restaurantStore,
      catalogStore,
      rbacStore,
      notificationService: {
        dispatch: async () => {
          throw new Error('Simulated notification outage');
        },
      },
      logger: createLogger({ level: 'error', environment: 'test' }),
    });
    const resilient = await failingOrderService.createCodOrder(customerId, 'idem-notif-fail-003', {
      ...codPayload,
      outletId: 'out_notif_rudra',
    });
    assert.equal(resilient.httpStatus, 201);

    console.log('✓ All transactional notification trigger tests passed (CP-13.03).');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
