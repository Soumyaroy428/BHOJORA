const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { isBlockedIpAddress, parseSafePublicHttpUrl } = require('../dist/middleware/ssrf-guard');
const { SingleflightCache } = require('../dist/middleware/singleflight');

async function main() {
  console.log('--- SSRF Guard, Singleflight & Audit Log Immutability Suite ---');

  // 1. SSRF IP & URL checks
  const blockedUrls = [
    'file:///etc/passwd',
    'ftp://example.com/file',
    'http://127.0.0.1/admin',
    'http://localhost:10000/health',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/internal',
    'http://172.16.0.5/internal',
    'http://192.168.1.10/router',
    'http://[::1]/loopback',
    'http://service.internal/api',
    'http://printer.local/',
    'http://[::ffff:127.0.0.1]/mapped',
  ];
  for (const url of blockedUrls) {
    assert.throws(() => parseSafePublicHttpUrl(url), `Expected SSRF block for ${url}`);
  }
  assert.equal(isBlockedIpAddress('127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('169.254.169.254'), true);
  assert.equal(isBlockedIpAddress('::1'), true);
  assert.equal(isBlockedIpAddress('8.8.8.8'), false);
  assert.equal(parseSafePublicHttpUrl('https://bhojora.in/api/v1/health').hostname, 'bhojora.in');

  // 2. SingleflightCache coalesces 10 concurrent calls into 1 loader execution
  let nowMs = 1_000;
  const cache = new SingleflightCache({ ttlMs: 5_000, maxEntries: 2, now: () => nowMs });
  let loadCount = 0;
  const loader = async () => {
    loadCount += 1;
    await new Promise((r) => setTimeout(r, 15));
    return { version: loadCount };
  };

  const results = await Promise.all(
    Array.from({ length: 10 }, () => cache.getOrLoad('regions', loader)),
  );
  assert.equal(loadCount, 1);
  assert.ok(results.every((r) => r.version === 1));

  // Cached hit does not trigger reload before TTL expires
  assert.equal((await cache.getOrLoad('regions', loader)).version, 1);
  assert.equal(loadCount, 1);

  // After TTL expires, transient loader failure returns stale cached value instead of crashing
  nowMs += 6_000;
  const stale = await cache.getOrLoad('regions', async () => {
    throw new Error('temporary db blip');
  });
  assert.equal(stale.version, 1);

  // Cold key failure rejects and clears in-flight state so next caller can retry
  await assert.rejects(() =>
    cache.getOrLoad('cold', async () => {
      throw new Error('initial failure');
    }),
  );
  assert.equal((await cache.getOrLoad('cold', loader)).version, 2);

  // 3. Audit log remains append-only in schema conventions
  const conventionsSrc = fs.readFileSync(
    path.join(__dirname, '../src/database/conventions.ts'),
    'utf8',
  );
  assert.ok(conventionsSrc.includes("auditLogs: 'audit_logs'"));
  assert.ok(conventionsSrc.includes('if (options.appendOnly)'));

  console.log('✓ SSRF guard, SingleflightCache, and audit-log immutability passed.');
}

main().catch((err) => {
  console.error('SSRF/Singleflight verification failed:', err);
  process.exit(1);
});
