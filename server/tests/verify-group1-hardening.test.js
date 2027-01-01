const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createSecurityHeadersMiddleware } = require('../dist/middleware/security');
const { validateEnv } = require('../dist/config/env');

function relativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const rgb = [0, 2, 4].map((offset) => {
    const channel = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function main() {
  console.log('--- Group 1 Security, Hardening & Contrast Suite ---');

  // 1. API responses carry Cache-Control: no-store + Pragma: no-cache
  const mw = createSecurityHeadersMiddleware(true);
  const runHeaders = (reqPath) => {
    const headers = {};
    mw({ path: reqPath }, { setHeader: (k, v) => (headers[k] = v) }, () => {});
    return headers;
  };
  const apiHeaders = runHeaders('/api/v1/orders');
  assert.equal(apiHeaders['Cache-Control'], 'no-store');
  assert.equal(apiHeaders['Pragma'], 'no-cache');
  assert.equal(apiHeaders['Strict-Transport-Security'], 'max-age=31536000; includeSubDomains');
  assert.equal(runHeaders('/health')['Cache-Control'], undefined);

  // 2. RECOVERY_TTL_SECONDS hard cap <= 3600s
  const baseEnv = {
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
  };
  assert.equal(validateEnv({ ...baseEnv, RECOVERY_TTL_SECONDS: '3600' }).recoveryTtlSeconds, 3600);
  assert.throws(() => validateEnv({ ...baseEnv, RECOVERY_TTL_SECONDS: '3601' }));

  // 3. In-flight GET dedup guards in customer-web apiClient
  const apiClientSrc = fs.readFileSync(
    path.join(__dirname, '../../client/customer-web/src/lib/apiClient.ts'),
    'utf8',
  );
  assert.ok(apiClientSrc.includes('inFlightGetRequests'));
  assert.ok(apiClientSrc.includes('!options.signal && !options.body'));
  assert.ok(apiClientSrc.includes('inFlightGetRequests.delete(dedupKey)'));

  // 4. Canonical DESIGN.md WCAG 2.1 AA contrast checks
  const checks = [
    { name: 'Primary CTA text on terracotta', fg: '#FFFCF8', bg: '#8D352A', min: 4.5 },
    { name: 'Success/forest text on cream card', fg: '#344B3E', bg: '#FFFCF8', min: 4.5 },
    { name: 'Success/forest text on warm canvas', fg: '#344B3E', bg: '#F7F1E6', min: 4.5 },
    { name: 'Dark ink on amber/turmeric accent', fg: '#171412', bg: '#E4A746', min: 4.5 },
    { name: 'Terracotta label on warm canvas', fg: '#8D352A', bg: '#F7F1E6', min: 4.5 },
  ];
  for (const c of checks) {
    const ratio = contrastRatio(c.fg, c.bg);
    assert.ok(ratio >= c.min, `${c.name} contrast ${ratio.toFixed(2)}:1 below WCAG AA ${c.min}:1`);
    console.log(`  PASS ${c.name}: ${ratio.toFixed(2)}:1`);
  }

  console.log('✓ Group 1 hardening, reset TTL, GET dedup, and WCAG contrast passed.');
}

main();
