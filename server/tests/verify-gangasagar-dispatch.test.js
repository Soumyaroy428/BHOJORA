/**
 * Phase 10 — CP-10.02 Gangasagar Dispatch Bounds & GPS Streaming Suite (51st suite)
 * Verifies approved Gangasagar delivery partners can go ONLINE and stream GPS
 * inside Phase 1 Regions 2/4/5, rejects out-of-area coordinates (Bay of Bengal / Delhi),
 * blocks unapproved riders, and preserves legacy Kolkata bounds for CP-18..CP-20.
 */

const assert = require('node:assert/strict');
const { createApp } = require('../dist/app.js');
const { validateEnv } = require('../dist/config/env.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryRbacStore } = require('../dist/modules/rbac/rbac.store.js');
const { InMemoryDeliveryStore } = require('../dist/modules/delivery/delivery.store.js');

console.log('--- Starting Gangasagar Dispatch Bounds & GPS Suite (CP-10.02) ---');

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

async function seedPartner(deliveryStore, userId, partnerId, status) {
  const now = new Date();
  await deliveryStore.createPartner({
    partnerId,
    userId,
    fullName: `Rider ${partnerId}`,
    phoneNormalized: '+919830011122',
    phoneMasked: '+91 ******1122',
    emailNormalized: `${partnerId}@example.com`,
    city: 'Kolkata',
    preferredZones: ['south'],
    vehicle: {
      type: 'MOTORCYCLE',
      model: 'Splendor',
      registrationMasked: 'WBXX-****-1234',
      registrationHash: `hash_${partnerId}`,
      hasHelmet: true,
    },
    documents: [],
    bankPayout: null,
    emergencyContact: null,
    status,
    rejectionReason: null,
    shiftStatus: 'OFFLINE',
    lastCoordinates: null,
    lastLocationAt: null,
    isThermalBagVerified: true,
    ratingAverage: 5,
    totalDeliveries: 0,
    submittedAt: now,
    reviewedAt: status === 'APPROVED' ? now : null,
    reviewedByUserId: status === 'APPROVED' ? 'admin_seed' : null,
    createdAt: now,
    updatedAt: now,
  });
}

async function run() {
  const config = validateEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_cp10_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-cp10-ok',
    JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-cp10-ok',
    PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-minimum-32-chars-cp10-ok',
  });

  const identityStore = new InMemoryIdentityStore();
  const rbacStore = new InMemoryRbacStore();
  const deliveryStore = new InMemoryDeliveryStore();

  const app = createApp({ config, identityStore, rbacStore, deliveryStore });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const rider = await seedUser(
      baseUrl,
      identityStore,
      {
        name: 'Gangasagar Rider',
        email: 'rider.gs@example.com',
        password: 'StrongPassword#2026',
      },
      'DELIVERY_PARTNER',
    );
    const pendingRider = await seedUser(
      baseUrl,
      identityStore,
      {
        name: 'Pending Rider',
        email: 'rider.pending@example.com',
        password: 'StrongPassword#2026',
      },
      'DELIVERY_PARTNER',
    );
    const opsAdmin = await seedUser(
      baseUrl,
      identityStore,
      {
        name: 'Ops Admin',
        email: 'ops.gs@example.com',
        password: 'StrongPassword#2026',
      },
      'OPS_ADMIN',
    );

    await seedPartner(deliveryStore, rider.userId, 'del_gs_approved', 'APPROVED');
    await seedPartner(deliveryStore, pendingRider.userId, 'del_gs_pending', 'UNDER_REVIEW');

    const riderHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${rider.token}`,
      'X-Bhojora-Active-Role': 'DELIVERY_PARTNER',
    };

    // 1. Unapproved rider blocked from going ONLINE (409)
    const pendingRes = await fetch(`${baseUrl}/delivery/profile/me/availability`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${pendingRider.token}`,
        'X-Bhojora-Active-Role': 'DELIVERY_PARTNER',
      },
      body: JSON.stringify({ shiftStatus: 'ONLINE', coordinates: [88.10575, 21.73] }),
    });
    assert.equal(pendingRes.status, 409);

    // 2. Approved rider can go ONLINE across all 3 active Gangasagar Phase 1 regions
    const regionCoords = [
      ['Region 2 (Krishnanagar)', [88.092519, 21.777352]],
      ['Region 5 (Rudranagar Bazar)', [88.10575, 21.73]],
      ['Region 4 (Kalibazar)', [88.078756, 21.670843]],
    ];
    for (const [label, coordinates] of regionCoords) {
      const res = await fetch(`${baseUrl}/delivery/profile/me/availability`, {
        method: 'PATCH',
        headers: riderHeaders,
        body: JSON.stringify({ shiftStatus: 'ONLINE', coordinates }),
      });
      assert.equal(res.status, 200, `${label} should allow rider ONLINE`);
      const body = await res.json();
      assert.equal(body.data.profile.shiftStatus, 'ONLINE');
    }

    // 3. Legacy Kolkata bounds remain accepted for CP-18..CP-20 compatibility
    const kolRes = await fetch(`${baseUrl}/delivery/profile/me/availability`, {
      method: 'PATCH',
      headers: riderHeaders,
      body: JSON.stringify({ shiftStatus: 'ONLINE', coordinates: [88.4317, 22.5806] }),
    });
    assert.equal(kolRes.status, 200);

    // 4. Out-of-area shift coordinates (Bay of Bengal & Delhi) rejected with 400
    for (const bad of [
      [88.1, 21.2],
      [77.21, 28.61],
    ]) {
      const badRes = await fetch(`${baseUrl}/delivery/profile/me/availability`, {
        method: 'PATCH',
        headers: riderHeaders,
        body: JSON.stringify({ shiftStatus: 'ONLINE', coordinates: bad }),
      });
      assert.equal(badRes.status, 400);
    }

    // Re-position rider inside Region 5 for dispatch + GPS streaming
    await fetch(`${baseUrl}/delivery/profile/me/availability`, {
      method: 'PATCH',
      headers: riderHeaders,
      body: JSON.stringify({ shiftStatus: 'ONLINE', coordinates: [88.10575, 21.73] }),
    });

    // 5. Trigger Gangasagar dispatch offer, accept it, and stream GPS pings inside Region 5
    const dispatchRes = await fetch(`${baseUrl}/delivery/dispatch/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opsAdmin.token}`,
        'X-Bhojora-Active-Role': 'OPS_ADMIN',
      },
      body: JSON.stringify({
        orderId: 'ord_gs_dispatch_01',
        outletId: 'out_gs_rudra',
        pickupLocation: {
          name: 'Rudranagar Spice Kitchen',
          addressLine: 'Main Road, Rudranagar Bazar',
          coordinates: [88.10575, 21.73],
        },
        dropLocation: {
          name: 'Sagar Diner',
          addressLine: 'Krishnanagar Main Road',
          coordinates: [88.092519, 21.777352],
        },
        estimatedDistanceKm: 5.4,
        estimatedDurationMinutes: 25,
        deliveryFeePaise: 3500,
      }),
    });
    assert.equal(dispatchRes.status, 201);
    const offer = (await dispatchRes.json()).data.offer;

    const acceptRes = await fetch(`${baseUrl}/delivery/jobs/${offer.offerId}/accept`, {
      method: 'POST',
      headers: riderHeaders,
    });
    assert.equal(acceptRes.status, 200);

    const gpsOkRes = await fetch(`${baseUrl}/delivery/assignments/${offer.offerId}/location`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ coordinates: [88.102, 21.745], speedKmph: 28 }),
    });
    assert.equal(gpsOkRes.status, 201);

    // 6. Out-of-area live GPS ping (Bay of Bengal) rejected with 400
    const gpsBadRes = await fetch(`${baseUrl}/delivery/assignments/${offer.offerId}/location`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ coordinates: [88.1, 21.2], speedKmph: 20 }),
    });
    assert.equal(gpsBadRes.status, 400);

    // 7. Region-aware dispatch selects nearest Gangasagar rider over Kolkata & farther riders
    const nearRider = await seedUser(
      baseUrl,
      identityStore,
      { name: 'Near R5 Rider', email: 'rider.near@example.com', password: 'StrongPassword#2026' },
      'DELIVERY_PARTNER',
    );
    const farRider = await seedUser(
      baseUrl,
      identityStore,
      { name: 'Far R5 Rider', email: 'rider.far@example.com', password: 'StrongPassword#2026' },
      'DELIVERY_PARTNER',
    );
    const kolRider = await seedUser(
      baseUrl,
      identityStore,
      { name: 'Kolkata Rider', email: 'rider.kol@example.com', password: 'StrongPassword#2026' },
      'DELIVERY_PARTNER',
    );
    await seedPartner(deliveryStore, nearRider.userId, 'del_gs_near', 'APPROVED');
    await seedPartner(deliveryStore, farRider.userId, 'del_gs_far', 'APPROVED');
    await seedPartner(deliveryStore, kolRider.userId, 'del_kol_only', 'APPROVED');

    // Position riders: Kolkata online first, Far R5 online, Near R5 online
    await deliveryStore.updatePartner('del_kol_only', {
      shiftStatus: 'ONLINE',
      lastCoordinates: [88.4317, 22.5806],
      lastLocationAt: new Date(),
    });
    await deliveryStore.updatePartner('del_gs_far', {
      shiftStatus: 'ONLINE',
      lastCoordinates: [88.13, 21.755],
      lastLocationAt: new Date(),
    });
    await deliveryStore.updatePartner('del_gs_near', {
      shiftStatus: 'ONLINE',
      lastCoordinates: [88.106, 21.731],
      lastLocationAt: new Date(),
    });

    const nearDispatchRes = await fetch(`${baseUrl}/delivery/dispatch/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opsAdmin.token}`,
        'X-Bhojora-Active-Role': 'OPS_ADMIN',
      },
      body: JSON.stringify({
        orderId: 'ord_gs_region_select_1',
        outletId: 'out_gs_rudra',
        pickupLocation: {
          name: 'Rudranagar Hub',
          addressLine: 'Rudranagar Bazar',
          coordinates: [88.10575, 21.73],
        },
        dropLocation: {
          name: 'Customer',
          addressLine: 'Harinbari',
          coordinates: [88.108, 21.734],
        },
        estimatedDistanceKm: 1.5,
        estimatedDurationMinutes: 15,
      }),
    });
    assert.equal(nearDispatchRes.status, 201);
    const nearOffer = (await nearDispatchRes.json()).data.offer;
    assert.equal(nearOffer.offeredToPartnerId, 'del_gs_near');

    // 8. Gangasagar Region 2 pickup with only a Kolkata rider online returns offered: false
    await deliveryStore.updatePartner('del_gs_near', { shiftStatus: 'OFFLINE' });
    await deliveryStore.updatePartner('del_gs_far', { shiftStatus: 'OFFLINE' });
    const noMatchRes = await fetch(`${baseUrl}/delivery/dispatch/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opsAdmin.token}`,
        'X-Bhojora-Active-Role': 'OPS_ADMIN',
      },
      body: JSON.stringify({
        orderId: 'ord_gs_region_nomatch',
        outletId: 'out_gs_krishna',
        pickupLocation: {
          name: 'Krishnanagar Kitchen',
          addressLine: 'Mandirtala',
          coordinates: [88.092519, 21.777352],
        },
        dropLocation: {
          name: 'Customer',
          addressLine: 'Phuldubi',
          coordinates: [88.095, 21.779],
        },
        estimatedDistanceKm: 1.2,
        estimatedDurationMinutes: 14,
      }),
    });
    assert.equal(noMatchRes.status, 201);
    const noMatch = (await noMatchRes.json()).data;
    assert.equal(noMatch.offered, false);
    assert.equal(noMatch.reason, 'NO_ELIGIBLE_PARTNERS_AVAILABLE');

    console.log('✓ All Gangasagar dispatch bounds & GPS streaming tests passed (CP-10.02/03).');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
