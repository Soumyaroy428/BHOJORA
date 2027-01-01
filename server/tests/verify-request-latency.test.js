/**
 * Production Readiness — Per-Route p95 Latency Tracker Suite (55th suite)
 */

const assert = require('node:assert/strict');
const {
  normalizeRoutePath,
  calculateP95Ms,
  RouteLatencyTracker,
} = require('../dist/middleware/request-context.js');

console.log('--- Starting Request Latency p95 Tracker Suite ---');

// 1. Dynamic ID normalization (prevents unbounded map cardinality)
assert.equal(
  normalizeRoutePath('/api/v1/orders/ord_abc123-def/tracking?foo=bar'),
  '/api/v1/orders/:id/tracking',
);
assert.equal(
  normalizeRoutePath('/api/v1/users/550e8400-e29b-41d4-a716-446655440000/profile'),
  '/api/v1/users/:id/profile',
);
assert.equal(normalizeRoutePath('/api/v1/items/507f1f77bcf86cd799439011'), '/api/v1/items/:id');
assert.equal(normalizeRoutePath('/api/v1/regions/4/outlets'), '/api/v1/regions/:id/outlets');

// 2. Nearest-rank p95 calculation
assert.equal(calculateP95Ms([]), 0);
assert.equal(calculateP95Ms([10, 20, 30, 40, 50, 60, 70, 80, 90, 1000]), 1000);
assert.equal(calculateP95Ms(Array.from({ length: 20 }, (_, i) => (i + 1) * 10)), 190);

// 3. Threshold & cooldown alert throttling
const tracker = new RouteLatencyTracker(500, 10, 60_000);
let alerts = 0;
for (let i = 0; i < 12; i++) {
  const res = tracker.record('GET', `/api/v1/orders/ord_${i}`, 650, 1_000 + i * 10);
  if (res.shouldAlert) alerts++;
}
assert.equal(alerts, 1, 'Expected exactly one throttled alert within cooldown window');

// Fires again after cooldown window elapses
const afterCooldown = tracker.record('GET', '/api/v1/orders/ord_99', 700, 65_000);
assert.equal(afterCooldown.shouldAlert, true);

// Bounded sample count (max 100)
for (let i = 0; i < 150; i++) {
  tracker.record('GET', '/api/v1/fast', 12, 100_000 + i);
}
const fastEntry = tracker.getSnapshot().find((r) => r.routeKey === 'GET /api/v1/fast');
assert.ok(fastEntry);
assert.equal(fastEntry.sampleCount, 100);
assert.equal(fastEntry.p95Ms, 12);

console.log('✓ All per-route p95 latency tracker checks passed.');
