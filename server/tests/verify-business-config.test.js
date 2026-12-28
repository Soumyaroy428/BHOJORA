/**
 * Phase 02 — CP-02.01 Gangasagar Marketplace Business Configuration Verification Suite
 */

const assert = require('assert');
const { validateEnv, ConfigValidationError } = require('../dist/config/env');
const { buildBhojoraBusinessConfig } = require('../dist/config/business-config');

function buildEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-with-at-least-32-characters',
    JWT_REFRESH_SECRET: 'test-refresh-secret-with-at-least-32-characters',
    ...overrides,
  };
}

console.log('--- Starting Business Config Verification Suite (CP-02.01) ---');

// 1. Validate Gangasagar defaults in validateEnv
const defaultConfig = validateEnv(buildEnv());
assert.strictEqual(defaultConfig.defaultCityCode, 'GANGASAGAR');
assert.strictEqual(defaultConfig.businessModelMode, 'GANGASAGAR_MARKETPLACE');
assert.strictEqual(defaultConfig.codEnabled, true);
assert.strictEqual(defaultConfig.onlinePaymentsEnabled, false);

// 2. Reject disabling both payment methods
assert.throws(
  () =>
    validateEnv(
      buildEnv({
        COD_ENABLED: 'false',
        ONLINE_PAYMENTS_ENABLED: 'false',
      }),
    ),
  (err) => err instanceof ConfigValidationError,
);

// 3. Build frozen business configuration and assert marketplace/compliance/region invariants
const businessConfig = buildBhojoraBusinessConfig(defaultConfig);
assert.strictEqual(businessConfig.launchLocation.regionCode, 'GANGASAGAR');
assert.strictEqual(businessConfig.launchLocation.district, 'South 24 Parganas');
assert.deepStrictEqual(businessConfig.payments.allowedMethods, ['COD']);
assert.strictEqual(businessConfig.compliance.fssaiMandatory, true);
assert.strictEqual(businessConfig.compliance.trustScoresEnabled, false);
assert.strictEqual(businessConfig.compliance.trustCardsEnabled, false);
assert.strictEqual(businessConfig.compliance.laboratoryWorkflowsEnabled, false);

assert.deepStrictEqual(
  businessConfig.regions.activePhase1Regions.map((r) => r.regionId),
  ['region_2_krishnanagar', 'region_5_rudranagar_bazar', 'region_4_kalibazar'],
);
assert.deepStrictEqual(businessConfig.regions.inactiveRegionIds, [
  'kachuberia',
  'chemaguri_dhablat',
]);
assert.deepStrictEqual(businessConfig.regions.overlapTieBreakPriority, [
  'region_2_krishnanagar',
  'region_4_kalibazar',
  'region_5_rudranagar_bazar',
]);

// 4. Optional online payment toggle expands allowedMethods only when enabled
const dualPaymentConfig = buildBhojoraBusinessConfig(
  validateEnv(buildEnv({ ONLINE_PAYMENTS_ENABLED: 'true' })),
);
assert.deepStrictEqual(dualPaymentConfig.payments.allowedMethods, [
  'COD',
  'UPI',
  'CARD',
  'NETBANKING',
]);

console.log('✓ All Gangasagar Business Configuration invariants passed (CP-02.01).');
