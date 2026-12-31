/**
 * Phase 11 — CP-11.02 COD Cash Ledger, Handover & Reconciliation Suite (52nd suite)
 */

const assert = require('node:assert/strict');
const { InMemoryFinanceStore } = require('../dist/modules/finance/finance.store.js');
const { FinanceService } = require('../dist/modules/finance/finance.service.js');

console.log('--- Starting COD Cash Ledger & Reconciliation Suite (CP-11.02) ---');

async function run() {
  const store = new InMemoryFinanceStore();
  const service = new FinanceService({ financeStore: store });

  // 1. Record COD cash collection in integer paise + verify COD_COLLECTED ledger entry
  const first = await service.recordCodCollection('rider_user_1', {
    orderId: 'ord_cod_101',
    outletId: 'out_gs_rudra',
    partnerId: 'del_gs_1',
    amountPaise: 38000,
    note: 'Cash collected at Rudranagar Bazar',
  });
  assert.equal(first.idempotentReplay, false);
  assert.equal(first.collection.status, 'COLLECTED');
  assert.equal(first.collection.amountPaise, 38000);

  // 2. Exact duplicate replays idempotently without duplicating ledger entries
  const replay = await service.recordCodCollection('rider_user_1', {
    orderId: 'ord_cod_101',
    outletId: 'out_gs_rudra',
    partnerId: 'del_gs_1',
    amountPaise: 38000,
  });
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.collection.collectionId, first.collection.collectionId);
  const ledgerAfterReplay = await service.listLedgerEntries();
  assert.equal(
    ledgerAfterReplay.filter((e) => e.entryType === 'COD_COLLECTED').length,
    1,
    'Duplicate collection must not duplicate ledger entry',
  );

  // 3. Conflicting duplicate (different amount or partner) rejected with 409 CONFLICT
  await assert.rejects(
    () =>
      service.recordCodCollection('rider_user_1', {
        orderId: 'ord_cod_101',
        outletId: 'out_gs_rudra',
        partnerId: 'del_gs_1',
        amountPaise: 10000,
      }),
    (err) => err.statusCode === 409,
  );
  await assert.rejects(
    () =>
      service.recordCodCollection('rider_user_2', {
        orderId: 'ord_cod_101',
        outletId: 'out_gs_rudra',
        partnerId: 'del_gs_2',
        amountPaise: 38000,
      }),
    (err) => err.statusCode === 409,
  );

  // Record a second collection for the same rider
  await service.recordCodCollection('rider_user_1', {
    orderId: 'ord_cod_102',
    outletId: 'out_gs_krishna',
    partnerId: 'del_gs_1',
    amountPaise: 22000,
  });

  const balanceBefore = await service.getRiderCodBalance('del_gs_1');
  assert.equal(balanceBefore.totalCollectedPaise, 60000);
  assert.equal(balanceBefore.totalHandedOverPaise, 0);
  assert.equal(balanceBefore.outstandingPaise, 60000);
  assert.equal(balanceBefore.collectionsCount, 2);

  // 4. Non-admin blocked from recording COD handover (403); MFA required for FINANCE_ADMIN
  await assert.rejects(
    () =>
      service.recordCodHandover('rider_user_1', 'DELIVERY_PARTNER', false, {
        partnerId: 'del_gs_1',
        actualHandedOverPaise: 60000,
      }),
    (err) => err.statusCode === 403,
  );
  await assert.rejects(
    () =>
      service.recordCodHandover('admin_1', 'FINANCE_ADMIN', false, {
        partnerId: 'del_gs_1',
        actualHandedOverPaise: 60000,
      }),
    (err) => err.statusCode === 403,
  );

  // 5. Partial/short handover records discrepancy accurately in integer paise
  const handover1 = await service.recordCodHandover('admin_1', 'FINANCE_ADMIN', true, {
    partnerId: 'del_gs_1',
    actualHandedOverPaise: 55000,
    hubName: 'Gangasagar Central Hub (Rudranagar)',
    reference: 'HUB-REC-001',
  });
  assert.equal(handover1.expectedPaise, 60000);
  assert.equal(handover1.discrepancyPaise, -5000);
  assert.equal(handover1.status, 'SHORT');

  const balanceAfter = await service.getRiderCodBalance('del_gs_1');
  assert.equal(balanceAfter.totalCollectedPaise, 60000);
  assert.equal(balanceAfter.totalHandedOverPaise, 55000);
  assert.equal(balanceAfter.outstandingPaise, 5000);

  // Second handover settles remaining balance cleanly (MATCHED)
  const handover2 = await service.recordCodHandover('admin_1', 'FINANCE_ADMIN', true, {
    partnerId: 'del_gs_1',
    actualHandedOverPaise: 5000,
  });
  assert.equal(handover2.status, 'MATCHED');
  assert.equal(handover2.discrepancyPaise, 0);

  const summary = await service.getCodSummary();
  assert.equal(summary.totalCollectedPaise, 60000);
  assert.equal(summary.totalHandedOverPaise, 60000);
  assert.equal(summary.totalOutstandingPaise, 0);
  assert.equal(summary.discrepancyPaise, -5000);

  // 6. createSettlementBatch() now awaits its PAYOUT ledger entry immediately
  const batch = await service.createSettlementBatch('admin_1', 'FINANCE_ADMIN', true, {
    batchName: 'Gangasagar Week 1',
    periodStartIso: '2026-12-24T00:00:00.000Z',
    periodEndIso: '2026-12-31T00:00:00.000Z',
    provider: 'BANK',
    payoutRecords: [
      { outletId: 'out_gs_rudra', outletName: 'Rudranagar Spice Kitchen', amountPaise: 32000 },
      { outletId: 'out_gs_krishna', outletName: 'Krishnanagar Meals', amountPaise: 18700 },
    ],
  });
  const allLedger = await service.listLedgerEntries();
  assert.ok(
    allLedger.some((e) => e.entryType === 'PAYOUT' && e.entityId === batch.batchId),
    'Expected awaited PAYOUT ledger entry immediately after createSettlementBatch',
  );

  // 7. listOutletSettlements isolates strictly to requested outlet
  const rudraSettlements = await service.listOutletSettlements('out_gs_rudra');
  assert.equal(rudraSettlements.totalSettledPaise, 32000);
  assert.equal(rudraSettlements.batches.length, 1);
  assert.equal(rudraSettlements.batches[0].outletAmountPaise, 32000);

  const kaliSettlements = await service.listOutletSettlements('out_gs_kali');
  assert.equal(kaliSettlements.totalSettledPaise, 0);
  assert.equal(kaliSettlements.batches.length, 0);

  console.log('✓ All COD cash ledger & reconciliation tests passed (CP-11.02).');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
