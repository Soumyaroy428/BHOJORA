# Phase 11 — COD Financial Engine, Cash Ledger & Reconciliation Audit

**Checkpoint:** `CP-11.01`  
**Date:** 2026-12-31  
**Scope:** Read-only audit of `server/src/modules/finance/` to design a real, idempotent Cash on Delivery (COD) financial ledger, rider cash balance tracking, handover reconciliation, and outlet settlement views for Gangasagar Phase 1.

---

## 1. Existing Primitives (Reusable — Zero Duplication)

Already implemented in `server/src/modules/finance/`:
- `RefundRecord` + `createRefundRequest()` / `approveRefund()` (integer paise, idempotency key, MFA-gated admin approval).
- `SettlementBatchRecord` + `createSettlementBatch()` / `listSettlementBatches()`.
- `PartnerEarningsRecord` + `createPartnerEarningsRecord()`.
- `LedgerEntryRecord` + `createLedgerEntryRecord()` / `listLedgerEntries()`.
- `PayoutReconciliationRecord` + `createPayoutReconciliation()` (discrepancy calculation in paise).

---

## 2. Gaps & Bugs Identified

| Item | Location | Gap / Risk |
| :--- | :--- | :--- |
| Unawaited ledger write | `finance.service.ts:242` | `createSettlementBatch()` calls `this.createLedgerEntryRecord(...)` with `void ledger;` — silent write loss risk. |
| Missing COD ledger types | `finance.types.ts:24–31` | `LEDGER_ENTRY_TYPES` lacks `COD_COLLECTED` and `COD_HANDOVER`. |
| Missing duplicate guard | `finance.store.ts` | No `orderId`-unique COD collection record preventing double cash collection. |
| Missing rider cash balance | `delivery.routes.ts` / `finance.routes.ts` | No rider-scoped endpoint returning `totalCollectedPaise`, `totalHandedOverPaise`, `outstandingPaise`. |
| Missing outlet settlement view | `finance.routes.ts` | Only admin-only `finance:settlement:read` exists; restaurant partners cannot view their own settlement batches. |
| Missing handover reconciliation | `finance.service.ts` | No service methods for `recordCodCollection()`, `recordCodHandover()`, `getRiderCodBalance()`, or `getCodSummary()`. |

---

## 3. COD Cash Lifecycle & Data Rules

```
ORDER_CONFIRMED (paymentId: null, COD due)
  -> DELIVERED (OTP verified) -> COD_COLLECTED (idempotent by orderId, exact server totalPayablePaise)
  -> COD_HANDOVER (rider hands cash to Gangasagar hub / admin)
  -> RECONCILED (expected vs actual discrepancy in integer paise)
```

- All monetary values stored strictly in **safe integer INR paise** (`FinanceService.assertPaiseCurrency`).
- Never mark COD as collected when an order is merely accepted or picked up.
- Duplicate `recordCodCollection()` calls for the same `orderId` return the existing record idempotently (or `409 CONFLICT` on mismatched amount/partner).
- Never trust client-submitted cash totals when recording collection; validate against authoritative `order.pricingBreakdown.totalPayablePaise`.

---

## 4. Sequential Execution Plan (`CP-11.02`–`CP-11.05`)

1. **`CP-11.02`** — Fix unawaited `createLedgerEntryRecord` in `createSettlementBatch()`; extend `finance.types.ts`, `finance.store.ts`, and `finance.service.ts` with `COD_COLLECTED`, `COD_HANDOVER`, idempotent `recordCodCollection()`, `recordCodHandover()`, `getRiderCodBalance()`, `getCodSummary()`, and `listOutletSettlements(outletId)`; add **52nd** backend test suite (`server/tests/verify-cod-finance.test.js`).
2. **`CP-11.03`** — Wire routes: `POST /finance/cod/collect`, `POST /finance/cod/handovers`, `GET /finance/cod/summary`, rider-scoped `GET /finance/riders/me/cod-ledger` (and/or `/delivery/profile/me/ledger`), and outlet-scoped `GET /finance/outlets/:outletId/settlements` with strict RBAC/ownership checks.
3. **`CP-11.04`** — Connect `delivery-mobile` Earnings/COD Cash Ledger tab (`CP-08.GAP-2` notice) and `restaurant-web` `SalesSettlementPanel.tsx` (`CP-07.GAP-1` notice) to real endpoints.
4. **`CP-11.05`** — Phase 11 Gate (`6/6` workspace `typecheck` & builds, `52/52` backend test suites, `security:secrets`).
