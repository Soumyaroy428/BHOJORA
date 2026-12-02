'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const { validateEnv } = require('../dist/config/env.js');
const { createLogger } = require('../dist/config/logger.js');
const { createApp } = require('../dist/app.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryTestOtpAdapter } = require('../dist/modules/identity/otp.adapter.js');
const { IdentityService } = require('../dist/modules/identity/identity.service.js');
const { InMemoryRbacStore } = require('../dist/modules/rbac/rbac.store.js');
const { InMemoryRestaurantStore } = require('../dist/modules/restaurant/restaurant.store.js');
const { InMemoryOrderStore } = require('../dist/modules/orders/orders.store.js');
const { InMemoryInspectorStore } = require('../dist/modules/inspector/inspector.store.js');
const { InspectorService } = require('../dist/modules/inspector/inspector.service.js');
const { InMemoryInspectionStore } = require('../dist/modules/inspection/inspection.store.js');
const { InspectionService } = require('../dist/modules/inspection/inspection.service.js');
const { InMemorySupportStore } = require('../dist/modules/support/support.store.js');
const { SupportService } = require('../dist/modules/support/support.service.js');
const { SafetyService } = require('../dist/modules/safety/safety.service.js');

const REPO_ROOT = path.resolve(__dirname, '../..');
const unitTestPath = path.join(REPO_ROOT, 'client/customer-web/tests/customerFeatures.test.mjs');

execFileSync(process.execPath, ['--experimental-strip-types', unitTestPath], {
  cwd: REPO_ROOT,
  stdio: 'inherit',
});

async function apiJson(baseUrl, urlPath, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}

async function verifyLiveCustomerFeatureApis() {
  console.log('--- Starting All-Orders Complaints & Restaurant Profile HTTP Integration Tests ---');
  const config = validateEnv({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '4099',
    LOG_LEVEL: 'error',
    CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:4173',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_cust_feat_test',
    REDIS_URL: 'redis://127.0.0.1:6379/0',
    JWT_ACCESS_SECRET: 'test_customer_features_access_secret_32_chars!',
    JWT_REFRESH_SECRET: 'test_customer_features_refresh_secret_32_chars!',
  });
  const logger = createLogger({ level: 'error' });
  const clock = { now: () => new Date('2026-12-02T17:00:00.000Z') };
  const identityStore = new InMemoryIdentityStore();
  const otpAdapter = new InMemoryTestOtpAdapter();
  const rbacStore = new InMemoryRbacStore();
  const restaurantStore = new InMemoryRestaurantStore();
  const orderStore = new InMemoryOrderStore();
  const inspectorStore = new InMemoryInspectorStore();
  const inspectionStore = new InMemoryInspectionStore();
  const supportStore = new InMemorySupportStore();

  const identityService = new IdentityService({
    config,
    logger,
    store: identityStore,
    otpAdapter,
    clock,
  });
  const inspectorService = new InspectorService({ inspectorStore, identityService, rbacStore });
  const inspectionService = new InspectionService({
    inspectionStore,
    inspectorStore,
    restaurantStore,
    rbacStore,
    identityService,
  });
  const supportService = new SupportService({ supportStore, orderStore, restaurantStore, clock });
  const safetyService = new SafetyService({
    inspectionStore,
    restaurantStore,
    inspectorStore,
    supportStore,
    clock,
  });

  const app = createApp({
    config,
    logger,
    identityService,
    rbacStore,
    restaurantStore,
    orderStore,
    inspectorStore,
    inspectorService,
    inspectionStore,
    inspectionService,
    supportStore,
    supportService,
    safetyService,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const regRes = await apiJson(baseUrl, '/api/v1/auth/register', {
      method: 'POST',
      body: {
        email: 'complaints.tester@bhojora.test',
        phone: '9830011223',
        password: 'TestPassword123!Safe',
        name: 'Aritra Bose',
        acceptTerms: true,
      },
    });
    assert.equal(regRes.status, 201, 'Customer registration must succeed');
    const token = regRes.json.data.tokens.accessToken;

    // 1. Submit complaint on a CONFIRMED (non-delivered) order
    const confirmedTicketRes = await apiJson(baseUrl, '/api/v1/support/tickets', {
      method: 'POST',
      token,
      body: {
        category: 'DELIVERY_DELAY',
        subject: 'Order CONFIRMED past 20 mins',
        description: 'Order #BHJ-2026-C101 has stayed at CONFIRMED for 22 minutes.',
        orderId: 'ord_live_confirmed_101',
        outletId: 'arsalan',
      },
    });
    assert.equal(confirmedTicketRes.status, 201, 'CONFIRMED order ticket creation must succeed');
    assert.equal(confirmedTicketRes.json.data.ticket.orderId, 'ord_live_confirmed_101');

    // 2. Submit complaint on a CANCELLED order (refund dispute)
    const cancelledTicketRes = await apiJson(baseUrl, '/api/v1/support/tickets', {
      method: 'POST',
      token,
      body: {
        category: 'PAYMENT_ISSUE',
        subject: 'Refund pending after cancellation',
        description: 'Order #BHJ-2026-X102 was cancelled; checking instant UPI reversal SLA.',
        orderId: 'ord_live_cancelled_102',
        outletId: 'balaram',
      },
    });
    assert.equal(cancelledTicketRes.status, 201, 'CANCELLED order ticket creation must succeed');

    // 3. List customer tickets and verify both appear
    const listRes = await apiJson(baseUrl, '/api/v1/support/tickets', { token });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.data.tickets.length, 2, 'Both order complaints must be returned');

    // 4. Verify public reviews endpoint used by TrustProfileDialog works cleanly
    const revRes = await apiJson(baseUrl, '/api/v1/support/outlets/arsalan/reviews?limit=6');
    assert.equal(revRes.status, 200);
    assert.equal(revRes.json.data.summary.outletId, 'arsalan');

    console.log('ALL LIVE CUSTOMER COMPLAINTS & PROFILE HTTP API TESTS PASSED CLEANLY.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

verifyLiveCustomerFeatureApis().catch((err) => {
  console.error(err);
  process.exit(1);
});
