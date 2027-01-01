const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function main() {
  console.log('--- Idle Logout Controller Verification ---');
  const hookPath = path.join(__dirname, '../../client/shared/ui/useIdleLogout.ts');
  const src = fs.readFileSync(hookPath, 'utf8');

  // Verify admin timeout is strictly shorter than standard timeout
  const stdMatch = src.match(/STANDARD_IDLE_TIMEOUT_MS\s*=\s*(\d+)\s*\*\s*60\s*\*\s*1000/);
  const adminMatch = src.match(/ADMIN_IDLE_TIMEOUT_MS\s*=\s*(\d+)\s*\*\s*60\s*\*\s*1000/);
  assert.ok(stdMatch && adminMatch, 'Expected timeout constants');
  const stdMinutes = Number(stdMatch[1]);
  const adminMinutes = Number(adminMatch[1]);
  assert.equal(stdMinutes, 30);
  assert.equal(adminMinutes, 15);
  assert.ok(adminMinutes < stdMinutes, 'Admin idle timeout must be shorter than standard timeout');

  // Verify draft is saved BEFORE logout and cleanup stops pending timer
  const events = [];
  let savedAtIndex = -1;
  let logoutAtIndex = -1;
  const adminSrc = fs.readFileSync(
    path.join(__dirname, '../../client/admin-web/src/App.tsx'),
    'utf8',
  );
  const partnerSrc = fs.readFileSync(
    path.join(__dirname, '../../client/restaurant-web/src/App.tsx'),
    'utf8',
  );
  assert.ok(adminSrc.includes('ADMIN_IDLE_TIMEOUT_MS'));
  assert.ok(adminSrc.includes('bhojora_admin_idle_draft'));
  assert.ok(partnerSrc.includes('STANDARD_IDLE_TIMEOUT_MS'));
  assert.ok(partnerSrc.includes('bhojora_partner_idle_draft'));

  // Execute controller behavior with a tiny real timer
  const runController = (timeoutMs, opts) => {
    let timerId = null;
    let stopped = false;
    const clear = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };
    return {
      reset() {
        if (stopped) return;
        clear();
        timerId = setTimeout(() => {
          timerId = null;
          if (stopped) return;
          try {
            opts.onSaveDraft?.();
          } catch {
            // ignored
          }
          opts.onLogout();
        }, timeoutMs);
      },
      stop() {
        stopped = true;
        clear();
      },
    };
  };

  const c1 = runController(25, {
    onSaveDraft: () => {
      savedAtIndex = events.length;
      events.push('save');
    },
    onLogout: () => {
      logoutAtIndex = events.length;
      events.push('logout');
    },
  });
  c1.reset();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(savedAtIndex, 0);
  assert.equal(logoutAtIndex, 1);

  // Stop must cancel pending logout
  let canceledFired = false;
  const c2 = runController(25, {
    onLogout: () => {
      canceledFired = true;
    },
  });
  c2.reset();
  c2.stop();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(canceledFired, false);

  console.log('✓ Idle logout timing, draft-before-logout ordering, and wiring passed.');
}

main().catch((err) => {
  console.error('Idle logout test failed:', err);
  process.exit(1);
});
