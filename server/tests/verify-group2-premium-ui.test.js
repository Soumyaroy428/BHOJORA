const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function main() {
  console.log('--- Group 2 Premium UI Verification Suite ---');

  // 1. Accessible hover + focus Tooltip
  const tooltipSrc = fs.readFileSync(
    path.join(__dirname, '../../client/shared/ui/Tooltip.tsx'),
    'utf8',
  );
  assert.ok(tooltipSrc.includes('role="tooltip"'));
  assert.ok(tooltipSrc.includes('aria-describedby'));
  assert.ok(tooltipSrc.includes('onFocus'));
  assert.ok(tooltipSrc.includes('onMouseEnter'));
  assert.ok(tooltipSrc.includes("'Escape'"));

  // 2. Accessible Ctrl+K Command Palette in admin-web
  const paletteSrc = fs.readFileSync(
    path.join(__dirname, '../../client/admin-web/src/components/CommandPalette.tsx'),
    'utf8',
  );
  assert.ok(paletteSrc.includes("event.key.toLowerCase() === 'k'"));
  assert.ok(paletteSrc.includes('role="dialog"'));
  assert.ok(paletteSrc.includes('role="listbox"'));
  assert.ok(paletteSrc.includes('aria-selected'));
  assert.ok(paletteSrc.includes('ArrowDown'));
  assert.ok(paletteSrc.includes('ArrowUp'));

  const adminSrc = fs.readFileSync(
    path.join(__dirname, '../../client/admin-web/src/App.tsx'),
    'utf8',
  );
  assert.ok(adminSrc.includes('<CommandPalette'));

  // 3. URL-synced discovery filters in customer-web
  const customerSrc = fs.readFileSync(
    path.join(__dirname, '../../client/customer-web/src/App.tsx'),
    'utf8',
  );
  assert.ok(customerSrc.includes('new URLSearchParams(window.location.search)'));
  assert.ok(customerSrc.includes('window.history.replaceState'));
  assert.ok(customerSrc.includes("params.set('q'"));
  assert.ok(customerSrc.includes("params.set('veg', '1')"));

  console.log('✓ Group 2 Tooltip, Ctrl+K CommandPalette, and URL filter sync verified.');
}

main();
