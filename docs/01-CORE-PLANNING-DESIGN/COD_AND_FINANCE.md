# BHOJORA — Cash on Delivery (COD) Workflow & Financial Architecture

**Checkpoint:** `CP-01.09` — Define COD workflow  
**Scope:** Gangasagar Primary COD Payment Lifecycle, Cash Ledger, Rider Handover & Admin Reconciliation  
**Related Specs:** [PRD.md](./PRD.md) · [ORDER_WORKFLOW.md](./ORDER_WORKFLOW.md) · [USER_ROLES_AND_PERMISSIONS.md](../03-SECURITY-QUALITY/USER_ROLES_AND_PERMISSIONS.md)

---

## 1. Payment Mode Policy (Gangasagar Launch)

- **Primary Payment Method:** **Cash on Delivery (`COD`)**, enabled by default across all active Phase 1 regions (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar`).
- **Secondary Optional Online Payment:** Architecture retained (`UPI`, `CARD`, `NETBANKING` via tokenized adapter layer), **disabled by default** via platform configuration flags (`onlinePaymentsEnabled: false`).
- **Currency & Arithmetic Precision:** Every monetary amount is stored and computed in **integer paise** (`INR * 100`) using `FinanceService.isSafeIntegerPaise` and `FinanceService.assertPaiseCurrency`. Clients never submit authoritative payment amounts (`FORBIDDEN_CLIENT_PAYMENT_OVERRIDE_FIELDS`).

---

## 2. COD Payment State Machine (Part 5.4)

### 2.1 Canonical COD Payment States

| State | Meaning | Permitted Transitions | Authorizing Actor / Trigger |
| :--- | :--- | :--- | :--- |
| `PENDING` | Order accepted/created for COD collection upon delivery; ₹0 collected so far | `COLLECTED`, `FAILED`, `DISPUTED` | System on order placement (`CP-01.08` Step 13) |
| `COLLECTED` | Exact payable cash confirmed collected by Rider after valid Delivery OTP | `PARTIALLY_REFUNDED`, `REFUNDED`, `DISPUTED` | Rider via `Module C` after Delivery OTP match |
| `PARTIALLY_REFUNDED` | Admin-approved partial refund issued (e.g., missing item / quality claim) | `REFUNDED`, `DISPUTED` | `FINANCE_ADMIN` / `OPS_ADMIN` / `SUPER_ADMIN` |
| `REFUNDED` | Full refund completed (terminal settlement adjustment) | *(Terminal)* | `FINANCE_ADMIN` / `OPS_ADMIN` / `SUPER_ADMIN` |
| `FAILED` | Order cancelled/rejected before delivery or delivery failed without cash collection | *(Terminal)* | System / Restaurant Reject / Customer Cancel / Admin |
| `DISPUTED` | Cash amount mismatch, fake collection claim, or unresolved delivery claim under review | `COLLECTED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED` | Rider / Customer Support / Admin Finance |

### 2.2 Non-Negotiable Timing Guardrail

> **Zero Premature Collection Rule:**  
> COD **must never** be marked `COLLECTED` when an order is created, accepted by the restaurant, prepared, marked ready, or picked up by the rider. `COLLECTED` is valid **only** during final delivery completion after Delivery OTP verification.

### 2.3 Phase 11 Shared Contract Alignment

Current contracts in [payments.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/client/shared/contracts/payments.ts) and [payments.types.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/server/src/modules/payments/payments.types.ts) currently define:
- `PAYMENT_METHODS`: `['UPI', 'CARD', 'NETBANKING']`
- `PAYMENT_PROVIDERS`: `['SANDBOX_RAZORPAY', 'SANDBOX_CASHFREE']`
- `PAYMENT_STATUSES`: `['CREATED', 'PENDING', 'UNKNOWN', 'CAPTURED', 'FAILED', 'CANCELLED']`

Phase 11 (`COD and Financial Engine`) will extend these contracts cleanly without breaking existing online payment types:
- Extend `PAYMENT_METHODS` with `'COD'`.
- Extend `PAYMENT_PROVIDERS` with `'INTERNAL_COD'`.
- Extend `PAYMENT_STATUSES` with `'COLLECTED'`, `'PARTIALLY_REFUNDED'`, `'REFUNDED'`, and `'DISPUTED'`.

---

## 3. 9-Step Delivery & COD Cash Collection Sequence

When a rider reaches the customer and executes delivery completion (`CP-01.08` Steps 21–24), the shared backend executes the following steps atomically (using MongoDB transactions when running on replica set deployments):

| Step | Backend Operation | Integrity & Security Check |
| :--- | :--- | :--- |
| **1** | **Validate Order** | Verify order belongs to authenticated `riderId`, status is active out-for-delivery/picked-up, and `paymentMethod === 'COD'`. |
| **2** | **Validate Delivery OTP** | Hash submitted 4-digit OTP and match against order's stored OTP hash; enforce retry throttling and fail cleanly on mismatch. |
| **3** | **Confirm Amount Payable** | Compare rider-confirmed `collectedAmountPaise` against server-stored `order.totalPayablePaise` (exact integer match required). |
| **4** | **Record Cash Collection** | Enforce `Idempotency-Key` + unique payment-per-order guard so duplicate taps/retries never double-collect. |
| **5** | **Create CashLedger Entry** | Append immutable `CashLedger` debit/liability record (`riderId`, `orderId`, `paymentId`, `amountPaise`, `entryType: 'COD_COLLECTED'`, `balanceAfterPaise`). |
| **6** | **Update Rider Cash Balance** | Atomically increment `deliveryPartner.cashOutstandingPaise` by `totalPayablePaise`. |
| **7** | **Record Collection Timestamp** | Persist server-clock `collectedAtIso` (never client device clock). |
| **8** | **Update Payment & Order Status** | Transition `Payment.status` -> `COLLECTED` and `Order.status` -> `DELIVERED`. |
| **9** | **Preserve Transaction History** | Append `OrderEvent` and immutable payment audit records; notify Customer, Restaurant, and Rider summary dashboards. |

---

## 4. Cash Handover, Reconciliation & Settlements

### 4.1 Rider Floating-Cash Threshold
- Each approved rider has a configured `maxCashThresholdPaise` (configured by Admin per Gangasagar region).
- When `cashOutstandingPaise` reaches a warning threshold, `Module C` displays a handover reminder; when it exceeds the hard cap, new high-value COD auto-assignments are paused until handover reconciliation occurs.

### 4.2 Cash Handover & Reconciliation (`CashSettlement` + `PayoutReconciliationRecord`)
1. Rider hands collected COD cash at the Rudranagar Bazar hub / authorized hub collection desk or verified bank/UPI transfer to Bhojora treasury.
2. Finance/Operations Admin (`Module D`, step-up MFA required) initiates reconciliation with declared `actualDepositedPaise`.
3. Backend computes discrepancy via `FinanceService.calculateDiscrepancyPaise(expectedPaise, actualPaise)`:
   - `discrepancyPaise === 0`: `CashSettlement` marked `RECONCILED`, `CashLedger` appends credit (`CASH_HANDOVER`), `cashOutstandingPaise` decrements cleanly.
   - `discrepancyPaise !== 0`: Records `DISCREPANCY_FLAGGED`, preserves deficit/surplus trace on rider's `CashLedger`, and writes a mandatory `AdminAuditLog` entry before resolution.
4. Restaurant payouts (`SettlementBatchRecord`) aggregate completed COD & net commission/fee balances (per [BUSINESS_RULES.md](./BUSINESS_RULES.md) Section 1 for commission deductions and `CP-01.11` for delivery fee rules) on configured payout cycles.

---

## 5. Refunds, Disputes & Duplicate Collection Prevention

### 5.1 Duplicate Collection Prevention
- Every COD collection API call requires a unique `Idempotency-Key` (`IDEMPOTENCY_TTL_SECONDS = 86_400` in `payments.types.ts`) and checks if `Payment.status === 'COLLECTED'` before mutating ledger balances.
- Repeated requests with the same `Idempotency-Key` return the existing settled response (`200 OK` replay) without incrementing `cashOutstandingPaise` a second time.
- Conflicting requests against an already `COLLECTED` order return `409 Conflict` (`COD_ALREADY_COLLECTED`).

### 5.2 Refunds on COD Orders
- Since Phase 1 Gangasagar launches without online auto-reversal, COD refunds are tracked through `RefundRecord` (`FinanceService.createRefundRequest` -> `approveRefund` by MFA-verified Admin) and fulfilled via platform wallet/UPI/bank payout or cash adjustment ledger entries, updating `Payment.status` to `PARTIALLY_REFUNDED` or `REFUNDED` (`CP-01.12` defines refund eligibility windows).

### 5.3 COD Dispute Handling (`DISPUTED`)
- Triggered if customer claims wrong change/unfulfilled items, rider reports customer refusal/short cash, or hub reconciliation identifies an unexplained cash gap.
- Moves `Payment.status` -> `DISPUTED`, pauses affected payout/handover line items until resolved by Finance/Support Admin, and logs resolution outcome into `AdminAuditLog`.

---

## 6. Auditability & Cross-Module Isolation

- **Rider Scope:** Riders see only their own `CashLedger` entries, `cashOutstandingPaise`, and personal `CashSettlement` history.
- **Restaurant Scope:** Restaurants see order-level settlement status (`COLLECTED` vs `PENDING` for pending delivery) and net settlement batches for their own `outletId` only; they cannot modify rider cash balances.
- **Customer Scope:** Customers see COD payable breakdown and final receipt/refund status for their own `customerId` only.
- **Admin Scope:** Full read across all regions plus MFA-gated reconciliation, settlement approval, refund authorization, and dispute resolution with immutable `AdminAuditLog` trails.
