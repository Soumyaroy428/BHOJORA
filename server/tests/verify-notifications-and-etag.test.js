const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const express = require('express');
const { InMemoryNotificationStore } = require('../dist/modules/notifications/notifications.store');
const { createGeolocationRouter } = require('../dist/modules/geolocation/geolocation.routes');

async function main() {
  console.log('--- Notifications Mark-All-Read, ETag 304 & Unsaved Warning Suite ---');

  // 1. User-isolated markAllAsRead
  const store = new InMemoryNotificationStore();
  const base = {
    channel: 'IN_APP',
    category: 'ORDER_LIFECYCLE',
    title: 'Order update',
    body: 'Status changed',
    status: 'DELIVERED',
    isRead: false,
    attemptCount: 1,
    createdAt: new Date(),
  };
  await store.saveNotification({ ...base, notificationId: 'n1', userId: 'u_a' });
  await store.saveNotification({ ...base, notificationId: 'n2', userId: 'u_a' });
  await store.saveNotification({ ...base, notificationId: 'n3', userId: 'u_b' });

  assert.equal(await store.markAllAsRead('u_a'), 2);
  assert.equal(await store.markAllAsRead('u_a'), 0);
  assert.equal((await store.getUserNotifications('u_a', { unreadOnly: true })).length, 0);
  assert.equal((await store.getUserNotifications('u_b', { unreadOnly: true })).length, 1);

  // Route order: /notifications/read-all must be registered before /notifications/:id/read
  const routesSrc = fs.readFileSync(
    path.join(__dirname, '../src/modules/notifications/notifications.routes.ts'),
    'utf8',
  );
  const readAllIdx = routesSrc.indexOf("'/notifications/read-all'");
  const readOneIdx = routesSrc.indexOf("'/notifications/:id/read'");
  assert.ok(readAllIdx > -1 && readOneIdx > -1 && readAllIdx < readOneIdx);

  // 2. Real HTTP ETag + 304 roundtrip on /api/v1/geolocation/regions
  const app = express();
  app.use('/api/v1', createGeolocationRouter());
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const url = `http://127.0.0.1:${port}/api/v1/geolocation/regions`;
    const first = await fetch(url);
    assert.equal(first.status, 200);
    const etag = first.headers.get('etag');
    assert.ok(etag && etag.startsWith('"'), 'Expected strong quoted ETag');
    assert.equal(first.headers.get('cache-control'), 'public, max-age=300');

    const second = await fetch(url, { headers: { 'If-None-Match': etag } });
    assert.equal(second.status, 304);
    assert.equal(await second.text(), '');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // 3. Unsaved changes hook attaches beforeunload only when dirty
  const hookSrc = fs.readFileSync(
    path.join(__dirname, '../../client/shared/ui/useUnsavedChangesWarning.ts'),
    'utf8',
  );
  assert.ok(hookSrc.includes('if (!isDirty'));
  assert.ok(hookSrc.includes("window.addEventListener('beforeunload'"));
  assert.ok(hookSrc.includes("window.removeEventListener('beforeunload'"));

  console.log('✓ markAllAsRead, ETag 304, and useUnsavedChangesWarning verified.');
}

main().catch((err) => {
  console.error('Notifications/ETag suite failed:', err);
  process.exit(1);
});
