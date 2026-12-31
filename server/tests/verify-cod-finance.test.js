/**
 * Phase 11 — CP-11.02 COD Financial Engine & Cash Ledger Primitives Suite (52nd suite)
 */

const assert = require('node:assert/strict');
const { InMemoryFinanceStore } = require('../dist/modules/finance/finance.store.js');
const { FinanceService } = require('../dist/modules/finance/finance.service.js');
const { InMemoryOrderStore } = require('../dist/modules/orders/orders.store.js');

console.log('--- Starting COD Finance & Cash Ledger Primitives Suite (CP-11.02) ---');

async function seedOrder(orderStore, { orderId, outletId, status, totalPayablePaise }) {
  const now = new Date();
  await orderStore.createOrderBundleAtomically({
    order: {
      orderId,
      orderNumber: `BHJ-${orderId}`,
      customerId: 'cust_cod_1',
      quoteId: `q_${orderId}`,
      paymentId: null,
      restaurantId: 'rest_1',
      outletId,
      outletName: 'Rudranagar Kitchen',
      brandName: 'Rudranagar Kitchen',
      outletInspectionStatus: 'NOT_INSPECTED',
      outletSafetyScore: null,
      status,
      version: 1,
      currency: 'INR',
      pricingBreakdown: {
        itemsSubtotalPaise: totalPayablePaise - 2000,
        discountPaise: 0,
        discountedSubtotalPaise: totalPayablePaise - 2000,
        packagingChargePaise: 0,
        deliveryBaseFeePaise: 2000,
        deliveryDistanceFeePaise: 0,
        deliveryFeePaise: 2000,
        platformFeePaise: 0,
        taxableSubtotalPaise: totalPayablePaise - 2000,
        gstTaxPaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        tipPaise: 0,
        totalPayablePaise,
        formattedTotalPayableInr: `₹${(totalPayablePaise / 100).toFixed(2)}`,
      },
      couponCode: null,
      addressSnapshot: {
        addressId: null,
        label: 'Home',
        streetAddress: 'Main Road',
        locality: 'Rudranagar Bazar',
        city: 'Gangasagar',
        zoneId: null,
        coordinates: [88.10575, 21.73],
      },
      estimatedDeliveryMinutes: 30,
      prepTimeMinutes: 20,
      specialInstructions: null,
      deliveryOtp: '1234',
      cancellation: null,
      confirmedAt: now,
      preparingAt: null,
      readyForPickupAt: null,
      outForDeliveryAt: null,
      deliveredAt: status === 'DELIVERED' ? now : null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    },
    items: [],
    events: [],
    outboxEvents: [],
  });
}

async function run() {
  const financeStore = new InMemoryFinanceStore();
  const orderStore = new InMemoryOrderStore();
  const financeService = new FinanceService({ financeStore, orderStore });

  await seedOrder(orderStore, {
    orderId: 'ord_pending',
    outletId: 'out_rudra',
    status: 'CONFIRMED',
    totalPayablePaise: 25000,
  });
  await seedOrder(orderStore, {
    orderId: 'ord_delivered_1',
    outletId: 'out_rudra',
    status: 'DELIVERED',
    totalPayablePaise: 38000,
  });
  await seedOrder(orderStore, {
    orderId: 'ord_delivered_2',
    outletId: 'out_krishna',
    status: 'DELIVERED',
    totalPayablePaise: 19000,
  });

  // 1. Reject COD collection on non-DELIVERED order (409)
  await assert.rejects(
    () =>
      financeService.recordCodCollection('admin_1', {
        orderId: 'ord_pending',
        partnerId: 'rider_a',
        amountPaise: 25000,
      }),
    (err) => err.statusCode === 409,
  );

  // 2. Reject forged amount mismatch against authoritative order total (409)
  await assert.rejects(
    () =>
      financeService.recordCodCollection('admin_1', {
        orderId: 'ord_delivered_1',
        partnerId: 'rider_a',
        amountPaise: 100,
      }),
    (err) => err.statusCode === 409,
  );

  // 3. Valid COD collection + idempotent replay
  const col1 = await financeService.recordCodCollection('rider_a_user', {
    orderId: 'ord_delivered_1',
    partnerId: 'rider_a',
    amountPaise: 38000,
  });
  assert.equal(col1.idempotentReplay, false);
  assert.equal(col1.collection.outletId, 'out_rudra');

  const replay = await financeService.recordCodCollection('rider_a_user', {
    orderId: 'ord_delivered_1',
    partnerId: 'rider_a',
    amountPaise: 38000,
  });
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.collection.collectionId, col1.collection.collectionId);

  // 4. Reject mismatched partner on duplicate orderId (409)
  await assert.rejects(
    () =>
      financeService.recordCodCollection('rider_b_user', {
        orderId: 'ord_delivered_1',
        partnerId: 'rider_b',
        amountPaise: 38000,
      }),
    (err) => err.statusCode === 409,
  );

  // Second order collected by rider_a
  await financeService.recordCodCollection('rider_a_user', {
    orderId: 'ord_delivered_2',
    partnerId: 'rider_a',
    amountPaise: 19000,
  });

  // 5. Partial handover with discrepancy recorded accurately in integer paise
  const hand1 = await financeService.recordCodHandover('admin_fin', {
    partnerId: 'rider_a',
    expectedPaise: 57000,
    actualPaise: 50000,
    hubRegionId: 'region_5_rudranagar_bazar',
    note: 'Short ₹70 pending shift close',
  });
  assert.equal(hand1.status, 'DISCREPANT');
  assert.equal(hand1.discrepancyPaise, -7000);

  const riderBal = await financeService.getRiderCodBalance('rider_a');
  assert.equal(riderBal.balance.totalCollectedPaise, 57000);
  assert.equal(riderBal.balance.totalHandedOverPaise, 50000);
  assert.equal(riderBal.balance.outstandingPaise, 7000);

  // 6. Admin summary aggregates accurately
  const summary = await financeService.getCodSummary();
  assert.equal(summary.totalCollectedPaise, 57000);
  assert.equal(summary.totalHandedOverPaise, 50000);
  assert.equal(summary.totalOutstandingPaise, 7000);
  assert.equal(summary.totalDiscrepancyPaise, -7000);
  assert.equal(summary.riders.length, 1);

  // 7. Settlement batch awaits PAYOUT ledger entry & outlet scoping isolates cleanly
  const nowIso = new Date().toISOString();
  await financeService.createSettlementBatch('admin_fin', 'FINANCE_ADMIN', true, {
    batchName: 'Gangasagar Week 1',
    periodStartIso: nowIso,
    periodEndIso: nowIso,
    provider: 'BANK',
    payoutRecords: [
      { outletId: 'out_rudra', outletName: 'Rudranagar Kitchen', amountPaise: 32300 },
      { outletId: 'out_krishna', outletName: 'Krishnanagar Kitchen', amountPaise: 16150 },
    ],
  });
  const rudraBatches = await financeService.listOutletSettlements('out_rudra');
  assert.equal(rudraBatches.length, 1);
  assert.equal(rudraBatches[0].payoutRecords.length, 1);
  assert.equal(rudraBatches[0].payoutRecords[0].outletId, 'out_rudra');

  const ledger = await financeService.listLedgerEntries();
  assert.equal(ledger.filter((e) => e.entryType === 'COD_COLLECTED').length, 2);
  assert.equal(ledger.filter((e) => e.entryType === 'COD_HANDOVER').length, 1);
  assert.equal(ledger.filter((e) => e.entryType === 'PAYOUT').length, 1);

  console.log('✓ All COD finance & cash ledger primitive tests passed (CP-11.02).');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
