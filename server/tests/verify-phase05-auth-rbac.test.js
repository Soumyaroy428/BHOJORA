/**
 * Phase 05 — CP-05.09 Auth & RBAC Transformation Verification Suite
 * Confirms active 9-role Gangasagar model, retired role lockout, MFA scope,
 * and least-privilege isolation across Customer, Restaurant, Delivery & Admin roles.
 */

const assert = require('node:assert/strict');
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

async function main() {
  console.log('--- Starting Phase 05 Auth & RBAC Transformation Suite (CP-05.09) ---');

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

  console.log('✓ All Phase 05 Auth & RBAC transformation checks passed (CP-05.09).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
