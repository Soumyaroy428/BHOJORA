const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const { verifyRawWebhookSignature } = require('../dist/modules/payments/payments.adapter');
const { PaymentService } = require('../dist/modules/payments/payments.service');

async function main() {
  console.log('--- Raw-Body Webhook Signature Verification ---');
  const secret = 'test-webhook-secret-at-least-32-chars-long';

  // Exact raw bytes with non-canonical whitespace & key order (simulates real Razorpay/Cashfree body)
  const rawString =
    '{\n  "amountPaise": 25000,\n  "providerPaymentId": "pay_raw_001",\n  "eventType": "payment.captured",\n  "eventId": "evt_raw_001"\n}';
  const rawBuf = Buffer.from(rawString, 'utf8');
  const validSig = nodeCrypto.createHmac('sha256', secret).update(rawBuf).digest('hex');

  assert.equal(verifyRawWebhookSignature(rawBuf, validSig, secret), true);
  // Flipping a single byte (space) must invalidate signature
  const tamperedBuf = Buffer.from(rawString.replace('  "amountPaise"', ' "amountPaise"'), 'utf8');
  assert.equal(verifyRawWebhookSignature(tamperedBuf, validSig, secret), false);
  // Wrong secret or malformed/empty signature must fail
  assert.equal(
    verifyRawWebhookSignature(rawBuf, validSig, 'other-secret-that-is-also-32-chars-long'),
    false,
  );
  assert.equal(verifyRawWebhookSignature(rawBuf, 'not-a-hex-sig', secret), false);
  assert.equal(verifyRawWebhookSignature(Buffer.alloc(0), validSig, secret), false);

  // PaymentService refuses unsigned or non-raw requests with 401
  let lookupCalls = 0;
  const service = new PaymentService({
    paymentStore: {
      getPaymentByProviderPaymentId: async () => {
        lookupCalls += 1;
        return null;
      },
    },
    pricingService: {},
    orderService: {},
    webhookSecret: secret,
    logger: { info() {}, warn() {}, error() {}, debug() {} },
  });

  const nowTs = String(Math.floor(Date.now() / 1000));
  const parsedBody = JSON.parse(rawString);

  await assert.rejects(
    () =>
      service.processSignedWebhook(
        'razorpay',
        { 'x-webhook-timestamp': nowTs },
        parsedBody,
        'req-1',
        rawBuf,
      ),
    (err) => err.statusCode === 401,
  );

  await assert.rejects(
    () =>
      service.processSignedWebhook(
        'razorpay',
        { 'x-webhook-timestamp': nowTs, 'x-razorpay-signature': validSig },
        parsedBody,
        'req-2',
        undefined,
      ),
    (err) => err.statusCode === 401,
  );

  // Tampered raw body fails with 401 before hitting DB lookup
  await assert.rejects(
    () =>
      service.processSignedWebhook(
        'razorpay',
        { 'x-webhook-timestamp': nowTs, 'x-razorpay-signature': validSig },
        parsedBody,
        'req-3',
        tamperedBuf,
      ),
    (err) => err.statusCode === 401,
  );
  assert.equal(lookupCalls, 0);

  // Valid raw-body signature passes signature check and reaches payment lookup (404 not found)
  await assert.rejects(
    () =>
      service.processSignedWebhook(
        'razorpay',
        { 'x-webhook-timestamp': nowTs, 'x-razorpay-signature': validSig },
        parsedBody,
        'req-4',
        rawBuf,
      ),
    (err) => err.statusCode === 404,
  );
  assert.equal(lookupCalls, 1);

  console.log('✓ Raw-body webhook signature verification passed.');
}

main().catch((err) => {
  console.error('Raw-body webhook test failed:', err);
  process.exit(1);
});
