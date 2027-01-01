const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function main() {
  console.log('--- Group B Frontend Helpers Verification ---');

  // 1. Vercel Cache-Control headers on all 4 SPAs
  for (const app of ['customer-web', 'admin-web', 'restaurant-web', 'delivery-mobile']) {
    const cfg = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../client', app, 'vercel.json'), 'utf8'),
    );
    const assetRule = cfg.headers.find((h) => h.source === '/assets/(.*)');
    const htmlRule = cfg.headers.find((h) => h.source === '/index.html');
    assert.ok(assetRule, `${app}: missing /assets/(.*) cache header`);
    assert.ok(
      assetRule.headers.some((h) => h.key === 'Cache-Control' && h.value.includes('immutable')),
      `${app}: assets must be immutable`,
    );
    assert.ok(htmlRule, `${app}: missing /index.html cache header`);
    assert.ok(
      htmlRule.headers.some((h) => h.key === 'Cache-Control' && h.value.includes('no-store')),
      `${app}: HTML must be no-store`,
    );
  }

  // 2. customer-web lazy splitting & connection-aware prefetch guards
  const appSrc = fs.readFileSync(
    path.join(__dirname, '../../client/customer-web/src/App.tsx'),
    'utf8',
  );
  assert.ok(appSrc.includes('lazy('));
  assert.ok(appSrc.includes('<Suspense fallback={null}>'));
  assert.ok(appSrc.includes('prefetchLikelyCustomerDialogs()'));

  const prefetchSrc = fs.readFileSync(
    path.join(__dirname, '../../client/customer-web/src/lib/prefetchDialogs.ts'),
    'utf8',
  );
  assert.ok(prefetchSrc.includes('saveData === true'));
  assert.ok(prefetchSrc.includes('slow-2g'));
  assert.ok(prefetchSrc.includes('2g'));

  // 3. Upload helper exports progress, cancel, and retry
  const uploadSrc = fs.readFileSync(
    path.join(__dirname, '../../client/shared/ui/uploadWithProgress.ts'),
    'utf8',
  );
  assert.ok(uploadSrc.includes('xhr.upload.onprogress'));
  assert.ok(uploadSrc.includes('activeXhr?.abort()'));
  assert.ok(uploadSrc.includes('attempt < maxRetries'));
  assert.ok(uploadSrc.includes('xhr.timeout = timeoutMs'));

  console.log('✓ Group B Cache-Control, lazy split, prefetch guards, and upload helper verified.');
}

main().catch((err) => {
  console.error('Group B helper test failed:', err);
  process.exit(1);
});
