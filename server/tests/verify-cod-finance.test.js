/**
 * Phase 11 — CP-11.02 + CP-11.03 COD Financial Engine, Cash Ledger & HTTP Routes Suite (52nd suite)
 */

const assert = require('node:assert/strict');
const { createApp } = require('../dist/app.js');
const { validateEnv } = require('../dist/config/env.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryRbacStore } = require('../dist/modules/rbac/rbac.store.js');
const { InMemoryDeliveryStore } = require('../dist/modules/delivery/delivery.store.js');
const { InMemoryFinanceStore } = require('../dist/modules/finance/finance.store.js');
const { FinanceService } = require('../dist/modules/finance/finance.service.js');
const { InMemoryOrderStore } = require('../dist/modules/orders/orders.store.js');

console.log('--- Starting COD Finance, Cash Ledger & HTTP Routes Suite (CP-11.02/03) ---');

async function seedOrder(orderStore, { orderId, outletId, status, totalPayablePaise }) {
  const now = new Date();
  await orderStore.createOrderBundleAtomically({
    order: {
      orderId,
      orderNumber: `BHJ-${orderId}`,
      customerId: 'cust_cod_1',
      quoteId: `q_${orderId}`,
      paymentId: null,
      restaurantId: 'rest_1',
      outletId,
      outletName: 'Rudranagar Kitchen',
      brandName: 'Rudranagar Kitchen',
      outletInspectionStatus: 'NOT_INSPECTED',
      outletSafetyScore: null,
      status,
      version: 1,
      currency: 'INR',
      pricingBreakdown: {
        itemsSubtotalPaise: totalPayablePaise - 2000,
        discountPaise: 0,
        discountedSubtotalPaise: totalPayablePaise - 2000,
        packagingChargePaise: 0,
        deliveryBaseFeePaise: 2000,
        deliveryDistanceFeePaise: 0,
        deliveryFeePaise: 2000,
        platformFeePaise: 0,
        taxableSubtotalPaise: totalPayablePaise - 2000,
        gstTaxPaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        tipPaise: 0,
        totalPayablePaise,
        formattedTotalPayableInr: `₹${(totalPayablePaise / 100).toFixed(2)}`,
      },
      couponCode: null,
      addressSnapshot: {
        addressId: null,
        label: 'Home',
        streetAddress: 'Main Road',
        locality: 'Rudranagar Bazar',
        city: 'Gangasagar',
        zoneId: null,
        coordinates: [88.10575, 21.73],
      },
      estimatedDeliveryMinutes: 30,
      prepTimeMinutes: 20,
      specialInstructions: null,
      deliveryOtp: '1234',
      cancellation: null,
      confirmedAt: now,
      preparingAt: null,
      readyForPickupAt: null,
      outForDeliveryAt: null,
      deliveredAt: status === 'DELIVERED' ? now : null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    },
    items: [],
    events: [],
    outboxEvents: [],
  });
}

async function seedUser(baseUrl, identityStore, input, extraRole) {
  const regRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, acceptTerms: true }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  const userId = regBody.data.user.id;
  if (extraRole) {
    await identityStore.updateUser(userId, { roles: ['CUSTOMER', extraRole] }, new Date());
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: input.email, password: input.password }),
    });
    assert.equal(loginRes.status, 200);
    return { userId, token: (await loginRes.json()).data.tokens.accessToken };
  }
  return { userId, token: regBody.data.tokens.accessToken };
}

async function run() {
  // === Part A: Service-level primitives (CP-11.02) ===
  const financeStore = new InMemoryFinanceStore();
  const orderStore = new InMemoryOrderStore();
  const financeService = new FinanceService({ financeStore, orderStore });

  await seedOrder(orderStore, {
    orderId: 'ord_pending',
    outletId: 'out_rudra',
    status: 'CONFIRMED',
    totalPayablePaise: 25000,
  });
  await seedOrder(orderStore, {
    orderId: 'ord_delivered_1',
    outletId: 'out_rudra',
    status: 'DELIVERED',
    totalPayablePaise: 38000,
  });
  await seedOrder(orderStore, {
    orderId: 'ord_delivered_2',
    outletId: 'out_krishna',
    status: 'DELIVERED',
    totalPayablePaise: 19000,
  });

  await assert.rejects(
    () =>
      financeService.recordCodCollection('admin_1', {
        orderId: 'ord_pending',
        partnerId: 'rider_a',
        amountPaise: 25000,
      }),
    (err) => err.statusCode === 409,
  );

  await assert.rejects(
    () =>
      financeService.recordCodCollection('admin_1', {
        orderId: 'ord_delivered_1',
        partnerId: 'rider_a',
        amountPaise: 100,
      }),
    (err) => err.statusCode === 409,
  );

  const col1 = await financeService.recordCodCollection('rider_a_user', {
    orderId: 'ord_delivered_1',
    partnerId: 'rider_a',
    amountPaise: 38000,
  });
  assert.equal(col1.idempotentReplay, false);

  const replay = await financeService.recordCodCollection('rider_a_user', {
    orderId: 'ord_delivered_1',
    partnerId: 'rider_a',
    amountPaise: 38000,
  });
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.collection.collectionId, col1.collection.collectionId);

  const hand1 = await financeService.recordCodHandover('admin_fin', {
    partnerId: 'rider_a',
    expectedPaise: 38000,
    actualPaise: 30000,
    hubRegionId: 'region_5_rudranagar_bazar',
  });
  assert.equal(hand1.status, 'DISCREPANT');
  assert.equal(hand1.discrepancyPaise, -8000);

  const nowIso = new Date().toISOString();
  await financeService.createSettlementBatch('admin_fin', 'FINANCE_ADMIN', true, {
    batchName: 'Gangasagar Week 1',
    periodStartIso: nowIso,
    periodEndIso: nowIso,
    provider: 'BANK',
    payoutRecords: [
      { outletId: 'out_rudra', outletName: 'Rudranagar Kitchen', amountPaise: 32300 },
      { outletId: 'out_krishna', outletName: 'Krishnanagar Kitchen', amountPaise: 16150 },
    ],
  });
  const ledgerEntries = await financeService.listLedgerEntries();
  assert.equal(ledgerEntries.filter((e) => e.entryType === 'PAYOUT').length, 1);

  // === Part B: HTTP Routes, RBAC & Ownership Isolation (CP-11.03) ===
  const config = validateEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_cp11_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-cp11-ok',
    JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-cp11-ok',
    PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-minimum-32-chars-cp11-ok',
  });
  const identityStore = new InMemoryIdentityStore();
  const rbacStore = new InMemoryRbacStore();
  const deliveryStore = new InMemoryDeliveryStore();
  const httpFinanceStore = new InMemoryFinanceStore();
  const app = createApp({
    config,
    identityStore,
    rbacStore,
    deliveryStore,
    orderStore,
    financeStore: httpFinanceStore,
  });

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const now = new Date();
    const rider = await seedUser(
      baseUrl,
      identityStore,
      { name: 'R5 Rider', email: 'r5.cod@example.com', password: 'StrongPassword#2026' },
      'DELIVERY_PARTNER',
    );
    const ownerRudra = await seedUser(
      baseUrl,
      identityStore,
      { name: 'Rudra Owner', email: 'owner.r5cod@example.com', password: 'StrongPassword#2026' },
      'RESTAURANT_OWNER',
    );
    const customer = await seedUser(baseUrl, identityStore, {
      name: 'Customer',
      email: 'cust.codfin@example.com',
      password: 'StrongPassword#2026',
    });
    const finAdmin = await seedUser(
      baseUrl,
      identityStore,
      { name: 'Finance Admin', email: 'fin.cod@example.com', password: 'StrongPassword#2026' },
      'FINANCE_ADMIN',
    );

    await deliveryStore.createPartner({
      partnerId: 'del_cod_r5',
      userId: rider.userId,
      fullName: 'R5 Rider',
      phoneNormalized: '+919830011223',
      phoneMasked: '+91 ******1223',
      emailNormalized: 'r5.cod@example.com',
      city: 'Kolkata',
      preferredZones: ['south'],
      vehicle: {
        type: 'MOTORCYCLE',
        model: 'Splendor',
        registrationMasked: 'WBXX-****-1111',
        registrationHash: 'hash_r5_cod',
        hasHelmet: true,
      },
      documents: [],
      bankPayout: null,
      emergencyContact: null,
      status: 'APPROVED',
      rejectionReason: null,
      shiftStatus: 'ONLINE',
      lastCoordinates: [88.10575, 21.73],
      lastLocationAt: now,
      isThermalBagVerified: true,
      ratingAverage: 5,
      totalDeliveries: 1,
      submittedAt: now,
      reviewedAt: now,
      reviewedByUserId: 'admin_seed',
      createdAt: now,
      updatedAt: now,
    });

    await rbacStore.upsertMembership({
      userId: ownerRudra.userId,
      restaurantId: 'rest_1',
      outletId: 'out_rudra',
      role: 'RESTAURANT_OWNER',
      status: 'ACTIVE',
      grantedByUserId: 'system_seed',
      now,
    });

    const riderHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${rider.token}`,
      'X-Bhojora-Active-Role': 'DELIVERY_PARTNER',
    };
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerRudra.token}`,
      'X-Bhojora-Active-Role': 'RESTAURANT_OWNER',
    };
    const customerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customer.token}`,
    };
    const finHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${finAdmin.token}`,
      'X-Bhojora-Active-Role': 'FINANCE_ADMIN',
    };

    // Unauth 401
    assert.equal((await fetch(`${baseUrl}/finance/cod/summary`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/finance/riders/me/cod-ledger`)).status, 401);

    // Customer blocked 403
    assert.equal(
      (
        await fetch(`${baseUrl}/finance/cod/collect`, {
          method: 'POST',
          headers: customerHeaders,
          body: JSON.stringify({ orderId: 'ord_delivered_1', amountPaise: 38000 }),
        })
      ).status,
      403,
    );

    // Rider blocked from non-DELIVERED (409) and forged amount (409)
    assert.equal(
      (
        await fetch(`${baseUrl}/finance/cod/collect`, {
          method: 'POST',
          headers: riderHeaders,
          body: JSON.stringify({ orderId: 'ord_pending', amountPaise: 25000 }),
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/finance/cod/collect`, {
          method: 'POST',
          headers: riderHeaders,
          body: JSON.stringify({ orderId: 'ord_delivered_1', amountPaise: 1 }),
        })
      ).status,
      409,
    );

    // Rider collects COD (spoofed partnerId & outletId ignored/derived server-side)
    const collectRes = await fetch(`${baseUrl}/finance/cod/collect`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({
        orderId: 'ord_delivered_1',
        partnerId: 'del_spoofed',
        outletId: 'out_spoofed',
        amountPaise: 38000,
      }),
    });
    assert.equal(collectRes.status, 201);
    const collected = (await collectRes.json()).data;
    assert.equal(collected.collection.partnerId, 'del_cod_r5');
    assert.equal(collected.collection.outletId, 'out_rudra');

    // Idempotent HTTP replay -> 200
    const replayRes = await fetch(`${baseUrl}/finance/cod/collect`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ orderId: 'ord_delivered_1', amountPaise: 38000 }),
    });
    assert.equal(replayRes.status, 200);
    assert.equal((await replayRes.json()).data.idempotentReplay, true);

    // Rider reads own COD ledger -> 200
    const ledgerRes = await fetch(`${baseUrl}/finance/riders/me/cod-ledger`, {
      headers: riderHeaders,
    });
    assert.equal(ledgerRes.status, 200);
    const ledgerBody = (await ledgerRes.json()).data;
    assert.equal(ledgerBody.balance.totalCollectedPaise, 38000);
    assert.equal(ledgerBody.balance.outstandingPaise, 38000);

    // Finance admin without MFA blocked on MFA-protected summary & handover endpoints (403)
    const sumRes = await fetch(`${baseUrl}/finance/cod/summary`, { headers: finHeaders });
    assert.equal(sumRes.status, 403);

    const noMfaHandover = await fetch(`${baseUrl}/finance/cod/handovers`, {
      method: 'POST',
      headers: finHeaders,
      body: JSON.stringify({ partnerId: 'del_cod_r5', expectedPaise: 38000, actualPaise: 38000 }),
    });
    assert.equal(noMfaHandover.status, 403);

    // Owner reads own outlet settlements (200), blocked from other outlet (403)
    const ownSetRes = await fetch(`${baseUrl}/finance/outlets/out_rudra/settlements`, {
      headers: ownerHeaders,
    });
    assert.equal(ownSetRes.status, 200);
    assert.equal((await ownSetRes.json()).data.totalSettledPaise, 0);

    const otherSetRes = await fetch(`${baseUrl}/finance/outlets/out_krishna/settlements`, {
      headers: ownerHeaders,
    });
    assert.equal(otherSetRes.status, 403);

    console.log('✓ All COD finance, cash ledger & HTTP route tests passed (CP-11.02/03).');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
