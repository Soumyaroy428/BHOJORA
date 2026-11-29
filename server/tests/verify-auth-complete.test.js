'use strict';

const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const http = require('node:http');

const { validateEnv } = require('../dist/config/env.js');
const { createLogger } = require('../dist/config/logger.js');
const { createApp } = require('../dist/app.js');
const { InMemoryIdentityStore } = require('../dist/modules/identity/identity.models.js');
const { InMemoryTestOtpAdapter } = require('../dist/modules/identity/otp.adapter.js');
const { IdentityService } = require('../dist/modules/identity/identity.service.js');

const ACCESS_SECRET = 'test-access-secret-minimum-32-chars-auth-01';
const REFRESH_SECRET = 'test-refresh-secret-minimum-32-chars-auth-02';

function createConfig(overrides = {}) {
  return validateEnv({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '4000',
    LOG_LEVEL: 'error',
    CORS_ALLOWED_ORIGINS: 'http://localhost:3000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/bhojora_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_ACCESS_SECRET: ACCESS_SECRET,
    JWT_REFRESH_SECRET: REFRESH_SECRET,
    ...overrides,
  });
}

function createClock(initialIso = '2026-11-29T10:00:00.000Z') {
  let nowMs = Date.parse(initialIso);
  return {
    now: () => new Date(nowMs),
    advanceSeconds(seconds) {
      nowMs += seconds * 1000;
    },
  };
}

function decodeJwtParts(token) {
  const parts = token.split('.');
  assert.equal(parts.length, 3, 'JWT must contain header.payload.signature');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  return { parts, header, payload };
}

function verifyHs256Signature(token, secret) {
  const [headerB64, payloadB64, sigB64] = token.split('.');
  const expected = nodeCrypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const actual = Buffer.from(sigB64, 'base64url');
  return expected.length === actual.length && nodeCrypto.timingSafeEqual(expected, actual);
}

async function withTestApp(config, clock, fn) {
  const logger = createLogger({ level: 'error' });
  const store = new InMemoryIdentityStore();
  const otpAdapter = new InMemoryTestOtpAdapter();
  const identityService = new IdentityService({ config, logger, store, otpAdapter, clock });
  const app = createApp({ config, logger, identityService, readyCheck: async () => true });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await fn({ baseUrl, otpAdapter, identityService, clock });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function apiJson(baseUrl, path, { method, body, token, ip = '10.10.0.1' } = {}) {
  const headers = {
    'X-Forwarded-For': ip,
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: method ?? (body !== undefined ? 'POST' : 'GET'),
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, headers: res.headers, json };
}

async function main() {
  // 1. Validate env caps LOGIN_MAX_FAILURES cleanly into <= 5 (default 4, 1h lockout)
  const defaultCfg = createConfig();
  assert.equal(defaultCfg.loginMaxFailures, 4, 'Default LOGIN_MAX_FAILURES must be 4');
  assert.equal(defaultCfg.loginLockoutSeconds, 3600, 'Default LOGIN_LOCKOUT_SECONDS must be 3600');
  const cappedCfg = createConfig({ LOGIN_MAX_FAILURES: '9' });
  assert.equal(cappedCfg.loginMaxFailures, 5, 'LOGIN_MAX_FAILURES must cap at 5 attempts');

  // 2. Full Auth Registration, Duplicate Guards, OTP Collision Messaging & Password Sign-In
  await withTestApp(createConfig(), createClock(), async ({ baseUrl, otpAdapter }) => {
    const pwWithSpaces = '  Bhojora@2026!  ';

    // Two email-only registrations must both succeed (no duplicate null phone collision)
    const noPhone1 = await apiJson(baseUrl, '/api/v1/auth/register', {
      body: {
        name: 'No Phone User 1',
        email: 'nophone1@bhojora.in',
        password: pwWithSpaces,
        acceptTerms: true,
      },
    });
    assert.equal(noPhone1.status, 201);

    const noPhone2 = await apiJson(baseUrl, '/api/v1/auth/register', {
      body: {
        name: 'No Phone User 2',
        email: 'nophone2@bhojora.in',
        password: pwWithSpaces,
        acceptTerms: true,
      },
    });
    assert.equal(noPhone2.status, 201);

    // Registration with email + phone
    const regRes = await apiJson(baseUrl, '/api/v1/auth/register', {
      body: {
        name: 'Ananya Sen',
        email: 'Ananya.Sen@bhojora.in',
        phone: '+91 98300 54321',
        password: pwWithSpaces,
        acceptTerms: true,
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.json.success, true);

    // Duplicate email -> 409 CONFLICT
    const dupEmail = await apiJson(baseUrl, '/api/v1/auth/register', {
      body: {
        name: 'Ananya Dup',
        email: 'ananya.sen@bhojora.in',
        password: pwWithSpaces,
        acceptTerms: true,
      },
    });
    assert.equal(dupEmail.status, 409);
    assert.equal(dupEmail.json.error.code, 'CONFLICT');
    assert.match(dupEmail.json.error.message, /already exists/i);

    // Duplicate phone -> 409 CONFLICT
    const dupPhone = await apiJson(baseUrl, '/api/v1/auth/register', {
      body: {
        name: 'Ananya Dup Phone',
        email: 'another@bhojora.in',
        phone: '9830054321',
        password: pwWithSpaces,
        acceptTerms: true,
      },
    });
    assert.equal(dupPhone.status, 409);
    assert.match(dupPhone.json.error.message, /already exists/i);

    // Sign in with padded uppercase email & untrimmed password -> 200
    const loginEmail = await apiJson(baseUrl, '/api/v1/auth/login', {
      body: { identifier: '  ANANYA.SEN@BHOJORA.IN ', password: pwWithSpaces },
    });
    assert.equal(loginEmail.status, 200);
    const { accessToken, refreshToken } = loginEmail.json.data.tokens;

    // JWT header, claims, and cryptographic HMAC-SHA256 verification
    assert.equal(verifyHs256Signature(accessToken, ACCESS_SECRET), true);
    assert.equal(verifyHs256Signature(refreshToken, REFRESH_SECRET), true);
    const decodedAccess = decodeJwtParts(accessToken);
    assert.equal(decodedAccess.header.alg, 'HS256');
    assert.equal(decodedAccess.header.typ, 'JWT');
    assert.equal(decodedAccess.payload.typ, 'access');
    assert.equal(decodedAccess.payload.sub, loginEmail.json.data.user.id);
    assert.ok(decodedAccess.payload.sid);

    // Tampered token, wrong secret & alg:none rejection -> 401
    const [h, p, s] = accessToken.split('.');
    const tamperedSig = `${h}.${p}.${s.slice(0, -1)}${s.endsWith('a') ? 'b' : 'a'}`;
    const tamperedRes = await apiJson(baseUrl, '/api/v1/users/me', { token: tamperedSig });
    assert.equal(tamperedRes.status, 401);

    const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
      'base64url',
    );
    const algNoneRes = await apiJson(baseUrl, '/api/v1/users/me', {
      token: `${algNoneHeader}.${p}.`,
    });
    assert.equal(algNoneRes.status, 401);

    // Valid Bearer JWT passes /users/me and Phone Sign In works with spaces
    const meRes = await apiJson(baseUrl, '/api/v1/users/me', { token: accessToken });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.data.id, loginEmail.json.data.user.id);

    const loginPhone = await apiJson(baseUrl, '/api/v1/auth/login', {
      body: { identifier: '98300 54321', password: pwWithSpaces },
    });
    assert.equal(loginPhone.status, 200);

    // Login history persisted in user_logins schema and exposed via GET /api/v1/auth/logins
    const loginsRes = await apiJson(baseUrl, '/api/v1/auth/logins', {
      token: loginPhone.json.data.tokens.accessToken,
    });
    assert.equal(loginsRes.status, 200);
    const loginMethods = loginsRes.json.data.logins.map((l) => l.authMethod);
    assert.ok(loginMethods.includes('register'), 'Register event must be recorded in user_logins');
    assert.ok(
      loginMethods.includes('password'),
      'Password login event must be recorded in user_logins',
    );

    // Refresh rotation & replay rejection
    const refresh1 = await apiJson(baseUrl, '/api/v1/auth/refresh', {
      body: { refreshToken },
    });
    assert.equal(refresh1.status, 200);
    assert.notEqual(refresh1.json.data.tokens.refreshToken, refreshToken);
    const replayRes = await apiJson(baseUrl, '/api/v1/auth/refresh', {
      body: { refreshToken },
    });
    assert.equal(replayRes.status, 401);

    // OTP user attempting Register with same phone receives clear Phone OTP / Recover conflict message
    const otpSend = await apiJson(baseUrl, '/api/v1/auth/otp/send', {
      body: { identifier: '9830099988', channel: 'sms' },
    });
    assert.equal(otpSend.status, 200);
    const latestOtp = otpAdapter.getLatestMessage('+919830099988');
    assert.ok(latestOtp, 'Latest SMS OTP message must be captured');
    const otpVerify = await apiJson(baseUrl, '/api/v1/auth/otp/verify', {
      body: {
        challengeId: otpSend.json.data.challengeId,
        identifier: '9830099988',
        otp: latestOtp.code,
        languagePreference: 'en-IN',
      },
    });
    assert.equal(otpVerify.status, 200);

    const registerAfterOtp = await apiJson(baseUrl, '/api/v1/auth/register', {
      body: {
        name: 'OTP User',
        email: 'otpuser@bhojora.in',
        phone: '9830099988',
        password: pwWithSpaces,
        acceptTerms: true,
      },
    });
    assert.equal(registerAfterOtp.status, 409);
    assert.match(registerAfterOtp.json.error.message, /Phone OTP/i);
  });

  // 3. Rate limiting: 4th wrong password blocks for 1h (default), and 5th wrong password blocks for 1h (max cap 5)
  for (const maxFailures of [4, 5]) {
    const clock = createClock();
    await withTestApp(
      createConfig({ LOGIN_MAX_FAILURES: String(maxFailures), LOGIN_LOCKOUT_SECONDS: '3600' }),
      clock,
      async ({ baseUrl }) => {
        const goodPw = 'ValidPass@2026!';
        const badPw = 'WrongPass@2026!';
        const reg = await apiJson(baseUrl, '/api/v1/auth/register', {
          body: {
            name: 'Rate Limit Test',
            email: `lock${maxFailures}@bhojora.in`,
            password: goodPw,
            acceptTerms: true,
          },
          ip: '10.20.0.5',
        });
        assert.equal(reg.status, 201);

        for (let attempt = 1; attempt < maxFailures; attempt += 1) {
          const res = await apiJson(baseUrl, '/api/v1/auth/login', {
            body: { identifier: `lock${maxFailures}@bhojora.in`, password: badPw },
            ip: '10.20.0.5',
          });
          assert.equal(
            res.status,
            401,
            `Attempt ${attempt} of ${maxFailures} must return 401 before lockout`,
          );
        }

        const lockoutRes = await apiJson(baseUrl, '/api/v1/auth/login', {
          body: { identifier: `lock${maxFailures}@bhojora.in`, password: badPw },
          ip: '10.20.0.5',
        });
        assert.equal(lockoutRes.status, 429, `Attempt ${maxFailures} must return 429 RATE_LIMITED`);
        assert.equal(lockoutRes.json.error.code, 'RATE_LIMITED');
        assert.equal(lockoutRes.headers.get('retry-after'), '3600');

        // Even valid password must remain blocked during the 1-hour lockout window
        const validDuringLock = await apiJson(baseUrl, '/api/v1/auth/login', {
          body: { identifier: `lock${maxFailures}@bhojora.in`, password: goodPw },
          ip: '10.20.0.5',
        });
        assert.equal(validDuringLock.status, 429);

        // After 1 hour (3600s), valid password succeeds cleanly and login history records failed + success
        clock.advanceSeconds(3601);
        const validAfterUnlock = await apiJson(baseUrl, '/api/v1/auth/login', {
          body: { identifier: `lock${maxFailures}@bhojora.in`, password: goodPw },
          ip: '10.20.0.5',
        });
        assert.equal(validAfterUnlock.status, 200);

        const lockLogins = await apiJson(baseUrl, '/api/v1/auth/logins', {
          token: validAfterUnlock.json.data.tokens.accessToken,
        });
        assert.equal(lockLogins.status, 200);
        const outcomes = lockLogins.json.data.logins.map((l) => l.outcome);
        assert.ok(outcomes.includes('FAILED_INVALID_CREDENTIALS'));
        assert.ok(outcomes.includes('SUCCESS'));
      },
    );
  }

  console.log(
    'Auth complete verification passed: registration duplicate guards, Phone OTP collision hint, JWT HS256 signing/tamper/refresh checks, and 4/5 failed login 1h lockouts verified.',
  );
}

main().catch((error) => {
  console.error('Auth complete verification failed:', error);
  process.exit(1);
});
