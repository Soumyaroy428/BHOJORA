/**
 * Phase 05 — CP-05.09–05.11 Auth & RBAC Transformation Verification Suite
 * Confirms active 9-role Gangasagar model, retired role lockout, MFA scope,
 * least-privilege isolation, CSRF protection, and guest-vs-protected API boundaries.
 */

const assert = require('node:assert/strict');
const express = require('express');
const { createErrorHandler } = require('../dist/middleware/error-handler.js');
const { AUTH_COOKIE_NAMES, verifyCookieCsrf } = require('../dist/middleware/auth.js');
const {
  ACTIVE_USER_ROLES,
  LEGACY_RETIRED_ROLES,
  isActiveUserRole,
} = require('../dist/modules/identity/identity.types.js');
const {
  PRIVILEGED_MFA_ROLES,
  ROLE_PERMISSION_MATRIX,
  assertCustomerSelfOrSupport,
  assertDeliveryJobAccess,
  assertMfaSatisfiedForRole,
  canAccessOutletScope,
  getPermissionsForRole,
  hasPermissionForRole,
  isPrivilegedMfaRole,
  resolveActiveRole,
} = require('../dist/modules/rbac/rbac.policy.js');
const { createGeolocationRouter } = require('../dist/modules/geolocation/geolocation.routes.js');
const { createIdentityRouter } = require('../dist/modules/identity/identity.routes.js');
const { IdentityService } = require('../dist/modules/identity/identity.service.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryTestOtpAdapter } = require('../dist/modules/identity/otp.adapter.js');
const { validateEnv } = require('../dist/config/env.js');

async function main() {
  console.log('--- Starting Phase 05 Auth & RBAC Transformation Suite (CP-05.09–05.11) ---');

  const sharedAuth = await import('../../client/shared/dist/contracts/auth.js');
  const sharedRbac = await import('../../client/shared/dist/contracts/rbac.js');

  // 1. Contract parity between server and @bhojora/shared
  assert.deepEqual([...ACTIVE_USER_ROLES], [...sharedAuth.ACTIVE_USER_ROLES]);
  assert.deepEqual([...LEGACY_RETIRED_ROLES], [...sharedAuth.LEGACY_RETIRED_ROLES]);
  assert.deepEqual([...PRIVILEGED_MFA_ROLES], [...sharedRbac.PRIVILEGED_MFA_ROLES]);
  assert.deepEqual(ROLE_PERMISSION_MATRIX, sharedRbac.ROLE_PERMISSION_MATRIX);

  // 2. Exactly 9 active roles & 3 retired roles
  assert.equal(ACTIVE_USER_ROLES.length, 9);
  assert.deepEqual([...LEGACY_RETIRED_ROLES], ['INSPECTOR', 'INSPECTION_REVIEWER', 'TRUST_ADMIN']);
  for (const role of ACTIVE_USER_ROLES) {
    assert.equal(isActiveUserRole(role), true);
    assert.ok(getPermissionsForRole(role).length > 0, `Active role ${role} must have permissions`);
  }

  // 3. Retired roles hold zero permissions, are excluded from MFA list, and cannot be activated
  for (const retired of LEGACY_RETIRED_ROLES) {
    assert.equal(isActiveUserRole(retired), false);
    assert.deepEqual([...getPermissionsForRole(retired)], []);
    assert.equal(isPrivilegedMfaRole(retired), false);
    assert.equal(resolveActiveRole([retired]), 'CUSTOMER');
    assert.equal(resolveActiveRole([retired, 'OPS_ADMIN']), 'OPS_ADMIN');
    assert.throws(() => resolveActiveRole([retired], retired));
    assert.equal(
      canAccessOutletScope({
        activeRole: retired,
        memberships: [],
        restaurantId: 'rest_1',
        outletId: 'out_1',
      }),
      false,
    );
  }

  // 4. Privileged MFA strictly enforces active admin roles only
  assert.deepEqual([...PRIVILEGED_MFA_ROLES], ['OPS_ADMIN', 'FINANCE_ADMIN', 'SUPER_ADMIN']);
  for (const adminRole of PRIVILEGED_MFA_ROLES) {
    assert.throws(() => assertMfaSatisfiedForRole(adminRole, false));
    assert.doesNotThrow(() => assertMfaSatisfiedForRole(adminRole, true));
  }
  assert.doesNotThrow(() => assertMfaSatisfiedForRole('CUSTOMER', false));
  assert.doesNotThrow(() => assertMfaSatisfiedForRole('DELIVERY_PARTNER', false));

  // 5. Least-privilege isolation across the 4 Bhojora modules
  assert.equal(hasPermissionForRole('CUSTOMER', 'ops:outlet:manage'), false);
  assert.equal(hasPermissionForRole('CUSTOMER', 'restaurant:menu:manage'), false);
  assert.equal(hasPermissionForRole('CUSTOMER', 'delivery:job:update'), false);
  assert.equal(hasPermissionForRole('DELIVERY_PARTNER', 'finance:refund:approve'), false);
  assert.equal(hasPermissionForRole('DELIVERY_PARTNER', 'restaurant:menu:manage'), false);
  assert.equal(hasPermissionForRole('RESTAURANT_OWNER', 'finance:refund:approve'), false);
  assert.equal(hasPermissionForRole('RESTAURANT_OWNER', 'system:admin:override'), false);
  assert.equal(hasPermissionForRole('OPS_ADMIN', 'ops:outlet:manage'), true);
  assert.equal(hasPermissionForRole('OPS_ADMIN', 'finance:refund:approve'), false);
  assert.equal(hasPermissionForRole('FINANCE_ADMIN', 'finance:refund:approve'), true);
  assert.equal(hasPermissionForRole('SUPER_ADMIN', 'system:admin:override'), true);

  // 6. IDOR & rider assignment boundaries
  assert.throws(() =>
    assertCustomerSelfOrSupport({
      activeRole: 'CUSTOMER',
      actorUserId: 'cust_a',
      targetCustomerId: 'cust_b',
    }),
  );
  assert.doesNotThrow(() =>
    assertCustomerSelfOrSupport({
      activeRole: 'SUPPORT_AGENT',
      actorUserId: 'agent_1',
      targetCustomerId: 'cust_b',
    }),
  );
  assert.throws(() =>
    assertDeliveryJobAccess({
      activeRole: 'DELIVERY_PARTNER',
      actorUserId: 'rider_a',
      assignedPartnerId: 'rider_b',
    }),
  );
  assert.doesNotThrow(() =>
    assertDeliveryJobAccess({
      activeRole: 'DELIVERY_PARTNER',
      actorUserId: 'rider_a',
      assignedPartnerId: 'rider_a',
    }),
  );

  // 7. Cookie CSRF double-submit & Origin enforcement (CP-05.11)
  const allowedOrigins = ['https://customer.bhojora.in'];
  const csrfToken = 'csrf_test_token_123456';
  assert.doesNotThrow(() => verifyCookieCsrf({ method: 'GET', headers: {} }, {}, allowedOrigins));
  assert.throws(() =>
    verifyCookieCsrf(
      { method: 'POST', headers: { origin: 'https://evil.example' } },
      { [AUTH_COOKIE_NAMES.csrfToken]: csrfToken },
      allowedOrigins,
    ),
  );
  assert.throws(() =>
    verifyCookieCsrf(
      { method: 'POST', headers: { origin: 'https://customer.bhojora.in' } },
      { [AUTH_COOKIE_NAMES.csrfToken]: csrfToken },
      allowedOrigins,
    ),
  );
  assert.throws(() =>
    verifyCookieCsrf(
      {
        method: 'POST',
        headers: { origin: 'https://customer.bhojora.in', 'x-csrf-token': 'wrong_token_00000000' },
      },
      { [AUTH_COOKIE_NAMES.csrfToken]: csrfToken },
      allowedOrigins,
    ),
  );
  assert.doesNotThrow(() =>
    verifyCookieCsrf(
      {
        method: 'POST',
        headers: { origin: 'https://customer.bhojora.in', 'x-csrf-token': csrfToken },
      },
      { [AUTH_COOKIE_NAMES.csrfToken]: csrfToken },
      allowedOrigins,
    ),
  );

  // 8. Guest browsing allowed on geolocation, protected endpoints require auth (CP-05.11)
  const testConfig = validateEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    SERVICE_NAME: 'bhojora-phase05-test',
    LOG_LEVEL: 'error',
    CORS_ALLOWED_ORIGINS: 'https://customer.bhojora.in',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'phase05_access_secret_min_32_characters_long!',
    JWT_REFRESH_SECRET: 'phase05_refresh_secret_min_32_characters_long!',
    OTP_HMAC_SECRET: 'phase05_otp_hmac_secret_min_32_characters_long!',
    DATA_HASH_SECRET: 'phase05_data_hash_secret_min_32_characters_long!',
    PAYMENT_WEBHOOK_SECRET: 'phase05_webhook_secret_min_32_characters_long!',
  });
  const identityService = new IdentityService({
    config: testConfig,
    store: new InMemoryIdentityStore(),
    otpAdapter: new InMemoryTestOtpAdapter(),
    logger: { error() {}, warn() {}, info() {}, debug() {} },
  });
  const app = express();
  app.use(express.json());
  app.use('/api/v1', createGeolocationRouter());
  app.use('/api/v1', createIdentityRouter(identityService, testConfig));
  app.use(createErrorHandler({ error() {}, warn() {}, info() {}, debug() {} }));

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const guestSvc = await fetch(`${baseUrl}/geolocation/serviceability?lat=21.73&lng=88.10575`);
    assert.equal(guestSvc.status, 200);
    const guestRegions = await fetch(`${baseUrl}/geolocation/regions`);
    assert.equal(guestRegions.status, 200);

    const meUnauth = await fetch(`${baseUrl}/users/me`);
    assert.equal(meUnauth.status, 401);
    const logoutUnauth = await fetch(`${baseUrl}/auth/logout`, { method: 'POST' });
    assert.equal(logoutUnauth.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('✓ All Phase 05 Auth, RBAC, CSRF & guest-boundary checks passed (CP-05.09–05.11).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
