# BHOJORA — End-to-End Ordering Workflow & Order State Machine

**Checkpoints:** `CP-01.08` (End-to-End Ordering Workflow) · `CP-01.14` (Formal Order State Machine)  
**Scope:** Gangasagar Hyperlocal Food Ordering & Delivery Platform (`Modules A–D`)  
**Related Specs:** [PRD.md](./PRD.md) · [USER_JOURNEYS.md](./USER_JOURNEYS.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [COD_AND_FINANCE.md](./COD_AND_FINANCE.md) · [USER_ROLES_AND_PERMISSIONS.md](../03-SECURITY-QUALITY/USER_ROLES_AND_PERMISSIONS.md)

---

## 1. Workflow Scope & Principles

This specification defines the end-to-end 25-step **Cash on Delivery (COD)** ordering workflow connecting:

- **Module A (`Customer Application`)** — Location check, discovery, menu, cart, checkout, OTP handoff, tracking.
- **Module B (`Restaurant Application`)** — Order inbox, acceptance/rejection, kitchen preparation, handoff to rider.
- **Module C (`Delivery Partner Application`)** — Assignment response, pickup, route execution, delivery OTP verification, COD cash collection.
- **Module D (`Administrator Dashboard`)** — Live order oversight, manual dispatch fallback, cash reconciliation, settlements & disputes.
- **Shared Backend & Ledger** — Single authoritative source for region serviceability, cart pricing, order state transitions, `OrderEvent` audit trail, and `CashLedger` reconciliation.

> **Authoritative Calculation & Integrity Rule:**  
> Clients **never** submit final prices, taxes, delivery fees, commissions, or payment statuses. The server enforces `FORBIDDEN_CLIENT_ORDER_OVERRIDE_FIELDS` and computes every monetary line item from persisted catalog, commission, and region pricing records (`CP-01.09`–`CP-01.11` define the detailed financial models). Optional online payment remains **disabled by default** in Phase 1; COD is the primary workflow.

---

## 2. Canonical 25-Step End-to-End Workflow (Happy Path)

```
Customer App           Shared Backend / Engine        Restaurant App        Delivery App          Admin Dashboard
    │                           │                           │                     │                      │
    ├─(1-2) Open & Pick Loc ───►│                           │                     │                      │
    │◄─(3-4) Region Check ──────┤ (Gangasagar GeoJSON/R2/4/5)│                    │                      │
    ├─(5-8) Browse & Cart ─────►│ (1 Restaurant / Cart)     │                     │                      │
    │◄─(9) Server Quote ────────┤                           │                     │                      │
    ├─(10-12) Addr + COD ──────►├─(13) Create Order + OTP ──►│ (14) Incoming Alert │                      │
    │                           │                           ├─(15) Accept ───────►│                      │
    │◄─ Status: Accepted ───────┼───────────────────────────┤                     │                      │
    │                           │                           ├─(16) Preparing ────►│                      │
    │                           │                           ├─(17) Ready ────────►├─(18) Dispatch Offer ─┤
    │                           │                           │                     ├─(19) Confirm Pickup ─┤
    │◄─ Out for Delivery ───────┼───────────────────────────┼─────────────────────┤                      │
    ├─(20-21) Share Delivery OTP┼───────────────────────────┼────────────────────►├─ Verify OTP + COD ───┤
    │                           │◄─(22-24) CashLedger + Delivered ────────────────┤                      │
    │◄─ Receipt & Review ───────┤                           ├─ Sales Updated      ├─ Cash Due Updated ───►├─(25) Reconcile Cash
```

| Step | Actor / Module | Action & System Behaviour | Preconditions & Key Guardrails |
| :--- | :--- | :--- | :--- |
| **1** | Customer (`Module A`) | Opens Bhojora Customer web/mobile client. | Session optional for browsing; login required prior to checkout (`CP-01.03`). |
| **2** | Customer (`Module A`) | Grants GPS geolocation, enters a Gangasagar locality/address, or drops a map pin. | GPS coordinates use `EPSG:4326`; manual fallback permitted on GPS denial. |
| **3** | Backend (`Geo`) | Checks location serviceability against active Phase 1 polygons and service radii. | Kachuberia and Chemaguri–Dhablat remain inactive until admin configuration. |
| **4** | Backend (`Geo`) | Resolves active `DeliveryRegion` (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, or `region_4_kalibazar`). | Overlap resolved by nearest centre (Haversine); tie-break: Region 2 -> 4 -> 5. |
| **5** | Customer (`Module A`) | Views open, admin-approved restaurants serving the detected region. | Excludes suspended, unapproved, offline, or out-of-region outlets. |
| **6** | Customer (`Module A`) | Selects a restaurant to open its detail and menu page. | Displays statutory FSSAI licence/registration and seller info. |
| **7** | Customer (`Module A`) | Browses menu categories, item availability, and customization options. | Out-of-stock items are clearly disabled and blocked at cart validation. |
| **8** | Customer (`Module A`) | Adds customized items to the cart. | Single-restaurant cart rule: prompt confirmation before switching outlets. |
| **9** | Backend (`Pricing`) | Computes authoritative subtotal, item customizations, delivery fee, tax, discount (if valid), and payable total. | Ignores any client-sent totals (`FORBIDDEN_CLIENT_ORDER_OVERRIDE_FIELDS`). |
| **10** | Customer (`Module A`) | Chooses a saved `DeliveryAddress` or adds a new serviceable address at checkout. | Server re-validates destination serviceability and distance at checkout. |
| **11** | Customer (`Module A`) | Selects **Cash on Delivery (COD)** (`online` disabled by default). | Eligibility checks apply for high-value COD thresholds or abuse flags. |
| **12** | Customer (`Module A`) | Confirms order placement with client-generated `Idempotency-Key`. | Duplicate taps with the same key return the existing order without double creation. |
| **13** | Backend (`Order`) | Validates stock, region, and pricing; persists `Order`, `OrderItem`s, `Payment (PENDING)`, hashed delivery OTP, and initial `OrderEvent`. | Atomic creation guarantees either complete persistence or clean rejection. |
| **14** | Restaurant (`Module B`) | Receives real-time incoming order alert (in-app alert + fallback notification). | Scoped strictly to owning outlet (`outletIds` RBAC boundary). |
| **15** | Restaurant (`Module B`) | Reviews kitchen load/stock and **Accepts** (with prep ETA) or **Rejects** (with structured reason). | Unacknowledged timeout triggers SLA alert and auto-escalation rules. |
| **16** | Restaurant (`Module B`) | Transitions order to **Preparing** as kitchen begins cooking. | Customer sees live preparation progress. |
| **17** | Restaurant (`Module B`) | Marks order **Ready for pickup** once packed and sealed. | Triggers dispatch eligibility if rider is not yet assigned. |
| **18** | Backend / Dispatch (`Module C`/`D`) | Evaluates online, approved, region-matched riders by availability, workload, and distance; assigns suitable rider (or Admin manually assigns). | Never assigns offline, unapproved, suspended, or busy-at-cap riders. |
| **19** | Rider (`Module C`) | Travels to restaurant, verifies order ID, and confirms **Pickup**. | Order transitions to out-for-delivery (`Picked up`); customer notified. |
| **20** | Rider (`Module C`) | Navigates to customer coordinates and follows delivery instructions. | Live tracking respects customer/rider privacy controls (active order only). |
| **21** | Customer & Rider (`Module A`/`C`) | Customer provides 4-digit **Delivery OTP**; Rider submits OTP to backend to confirm handoff. | OTP is verified against stored hash; bounded retry rate limits prevent brute-force guessing. |
| **22** | Rider (`Module C`) | Collects exact COD cash from customer and submits COD collection confirmation (`Idempotency-Key`). | Collection is rejected if order is not in active delivery/OTP-verified state; duplicate confirmation blocked. |
| **23** | Backend (`COD Finance`) | Updates `Payment` -> `COLLECTED`, appends immutable `CashLedger` entry, and increments rider's `cashOutstanding`. | COD is **never** marked collected at acceptance or pickup. |
| **24** | Backend (`Order`) | Marks `Order` as **Delivered / Completed**, records delivery timestamp, and writes `OrderEvent`. | Enables customer rating/review and support issue reporting. |
| **25** | Rider & Admin (`Module C`/`D`) | Rider hands over collected cash; Admin reconciles ledger, closes `CashSettlement` batch, and schedules restaurant payout. | Dual-party reconciliation creates an immutable `AdminAuditLog` entry. |

---

## 3. Lifecycle Alignment: Existing Codebase vs. Gangasagar Target

Currently, [orders.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/client/shared/contracts/orders.ts) and [orders.types.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/server/src/modules/orders/orders.types.ts) model a 7-state lifecycle (`ORDER_STATUSES` / `ORDER_STATUSES_RUNTIME`). Phase 09 extends this cleanly to support explicit **Restaurant Acceptance vs. Pending Acceptance** and **Picked Up vs. Rejected** states without breaking shared contract stability:

| Part 5.2 Target Stage | Existing Contract Status (`ORDER_STATUSES`) | Planned Phase 09 Target Mapping | Triggering Actor | COD `Payment` State |
| :--- | :--- | :--- | :--- | :--- |
| *(Pre-order / Online Hold)* | `AWAITING_PAYMENT` | Retained **only** when optional online payment is enabled in future | System / Gateway | `PENDING` |
| **Pending acceptance** | `CONFIRMED` *(initial COD placement)* | Dedicated `PENDING_ACCEPTANCE` (or `CONFIRMED` before restaurant `accept` event) | Customer Checkout | `PENDING` |
| **Accepted** | `CONFIRMED` *(post-outlet ack)* | Explicit `ACCEPTED` after restaurant acknowledgement (`prepMinutes` captured) | Restaurant | `PENDING` |
| **Preparing** | `PREPARING` | `PREPARING` | Restaurant | `PENDING` |
| **Ready for pickup** | `READY_FOR_PICKUP` | `READY_FOR_PICKUP` | Restaurant | `PENDING` |
| **Picked up** | `OUT_FOR_DELIVERY` | `PICKED_UP` / `OUT_FOR_DELIVERY` (once rider confirms pickup) | Rider | `PENDING` |
| **Completed** | `DELIVERED` | `DELIVERED` (`COMPLETED` business alias after OTP + COD collection) | Rider + OTP | `COLLECTED` |
| **Rejected** | `CANCELLED` *(via `RESTAURANT_REJECTED` reason)* | Explicit `REJECTED` (or `CANCELLED` with mandatory rejection reason) | Restaurant | `FAILED` / `VOID` |
| **Cancelled** | `CANCELLED` | `CANCELLED` with actor-scoped `ORDER_CANCEL_REASONS` | Customer / Restaurant / Admin | `PENDING` -> `VOID` or Refund Flow |

*(Full state transition tables, guards, concurrency locks, and `ORDER_EVENT_TYPES` updates will be specified in **`CP-01.14` — Define order state machine**.)*

---

## 4. Alternate, Cancellation & Exception Workflows

### 4.1 Location & Serviceability Block (Steps 2–4)
- If customer coordinates fall outside all active Phase 1 polygons/radii (including inactive Kachuberia or Chemaguri–Dhablat), ordering is blocked at discovery/checkout with a clear **Out of Service Area** message showing the nearest active Gangasagar hub.

### 4.2 Restaurant Rejection & Timeout (Steps 14–15)
- **Explicit Rejection:** Restaurant selects a mandatory rejection reason (`OUT_OF_STOCK`, `KITCHEN_OVERLOADED`, `CLOSING_SOON`, `INVALID_INSTRUCTIONS`). Order ends immediately, customer receives notification, and no COD liability is created.
- **Acceptance Timeout:** If unacknowledged beyond SLA threshold, system flags the order for admin/support intervention and cancels cleanly if configured TTL expires.

### 4.3 Customer & Restaurant Cancellations
- **Pre-Acceptance / Existing `CUSTOMER_CANCELLABLE_STATUSES_SET`:** Customer may self-cancel free of penalty before preparation starts.
- **Post-Preparation (`OUTLET_CANCELLABLE_STATUSES_SET` -> `READY_FOR_PICKUP`+):** Customer self-cancellation is locked to prevent food-waste fraud; customer must contact Admin/Support (`CP-01.12` defines cancellation & refund policy matrix).
- **Order Already Handed to Rider:** Only Admin Operations can force-cancel and record inventory/rider adjustment logs.

### 4.4 Rider Assignment Failure & Reassignment (Steps 18–19)
- If zero eligible riders are online in the restaurant's region or offers time out/decline, dispatch queues automatic retry and emits an **Unassigned Ready Order Alert** to Admin (`Module D`) for manual rider assignment.
- Order never displays a fabricated rider name or live tracking feed while unassigned.

### 4.5 Delivery Failure & COD Disputes (Steps 20–24)
- **Customer Unreachable / Refuses Order / Fails OTP:** Rider logs a structured delivery failure incident (`CUSTOMER_UNREACHABLE`, `CUSTOMER_REFUSED_COD`, `OTP_MISMATCH_LOCKED`) via `Module C`; order routes to Admin Support (`Module D`) rather than closing silently as `COLLECTED`.
- **No Premature Collection:** Transitioning to `DELIVERED` without valid Delivery OTP + server COD confirmation is blocked at the API/service boundary.

---

## 5. Non-Negotiable Workflow Security & Data Rules

1. **Resource Ownership:** Every read/transition checks authenticated user identity + module boundary (`customerUserId`, `outletId`, `riderId`, or `ADMIN` role).
2. **Idempotent Mutations:** Order placement (`Step 12`), pickup confirmation (`Step 19`), and COD collection (`Step 22`) require `Idempotency-Key` protection against network retries common in island/coastal connectivity.
3. **Immutable Audit Trail:** Every step mutation appends an `OrderEvent` (actor ID, role, previous state, new state, timestamp, reason) and COD transitions append a `CashLedger` entry.
4. **Cross-Specification Alignment:**
   - Financial & Commission Rules -> [COD_AND_FINANCE.md](./COD_AND_FINANCE.md) & [BUSINESS_RULES.md](./BUSINESS_RULES.md) Section 1–2 (`CP-01.09`–`CP-01.11`)
   - Cancellation & Refund Policy -> [BUSINESS_RULES.md](./BUSINESS_RULES.md) Section 3 (`CP-01.12`)
   - Serviceability Matrix -> [BUSINESS_RULES.md](./BUSINESS_RULES.md) Section 4 (`CP-01.13`)
   - Formal Order State Machine -> Section 6 below (`CP-01.14`)

---

## 6. Formal Order State Machine Specification (`CP-01.14`)

### 6.1 Target Canonical State Set (Phase 09 Evolution)

Phase 09 evolves `ORDER_STATUSES` in [orders.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/client/shared/contracts/orders.ts) and [orders.types.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/server/src/modules/orders/orders.types.ts) from the current 7-state set (`AWAITING_PAYMENT`, `CONFIRMED`, `PREPARING`, `READY_FOR_PICKUP`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`) into a deterministic **9-state** lifecycle that cleanly separates customer placement from restaurant acceptance and outlet rejection from generic cancellation:

| State Key | Business Meaning | Terminal? | COD Payment State | Customer Self-Cancel? | Outlet Cancel? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AWAITING_PAYMENT` | Pre-payment hold *(only if optional online payment enabled)* | No | `PENDING` | Yes | No |
| `PENDING_ACCEPTANCE` | COD order placed; awaiting restaurant acknowledgement | No | `PENDING` | Yes | Reject only |
| `ACCEPTED` | Restaurant accepted order with `prepTimeMinutes` *(replaces overloaded `CONFIRMED`)* | No | `PENDING` | No *(Contact Support)* | Yes (`OUTLET_CANCELLABLE`) |
| `PREPARING` | Kitchen actively cooking | No | `PENDING` | No | Yes (`OUTLET_CANCELLABLE`) |
| `READY_FOR_PICKUP` | Food packed & sealed; rider pickup ready | No | `PENDING` | No | No *(Admin override)* |
| `OUT_FOR_DELIVERY` | Assigned rider confirmed pickup & en route (`Picked up`) | No | `PENDING` | No | No *(Admin override)* |
| `DELIVERED` | Delivery OTP verified & COD cash confirmed `COLLECTED` (`Completed`) | **Yes** (`[]`) | `COLLECTED` | No | No |
| `REJECTED` | Restaurant declined before prep or acceptance SLA timed out | **Yes** (`[]`) | `FAILED` | No | No |
| `CANCELLED` | Cancelled after acceptance (customer pre-prep rule, outlet emergency, or admin intervention) | **Yes** (`[]`) | `FAILED` / Refund | No | No |

### 6.2 Permitted State Transitions & Guard Matrix

Any transition absent from this matrix must return **`409 Conflict` (`INVALID_STATE_TRANSITION`)**:

| From State | To State | Event Trigger (`ORDER_EVENT_TYPES`) | Authorized Actor(s) | Mandatory Preconditions / Guards | Side Effects |
| :--- | :--- | :--- | :--- | :--- | :--- |
| *(None)* | `PENDING_ACCEPTANCE` | `ORDER_CREATED` | Customer (`CUSTOMER`) | Valid serviceable address, stock OK, verified 600s quote, `Idempotency-Key`, COD allowed | Persist `Order`, hashed 4-digit OTP, `Payment(PENDING)`, notify outlet |
| *(None)* | `AWAITING_PAYMENT` | `ORDER_CREATED` | Customer (`CUSTOMER`) | Only when `onlinePaymentsEnabled === true` | Hold inventory until payment capture |
| `AWAITING_PAYMENT` | `PENDING_ACCEPTANCE` | `PAYMENT_LINKED` | System Webhook / Reconciler | Verified gateway capture event | Notify outlet of paid incoming order |
| `AWAITING_PAYMENT` | `CANCELLED` | `ORDER_CANCELLED` | Customer / System Timeout | Payment failed or hold expired | Release inventory, `Payment -> FAILED` |
| `PENDING_ACCEPTANCE` | `ACCEPTED` | `ORDER_CONFIRMED` | Restaurant (`outletId` owner/staff) | `prepTimeMinutes` valid integer (`1..180`); outlet online | Freeze SLA timer, notify customer |
| `PENDING_ACCEPTANCE` | `REJECTED` | `ORDER_CANCELLED` *(or `ORDER_REJECTED`)* | Restaurant (`outletId`) or System SLA | Structured reason (`OUTLET_OUT_OF_STOCK`, `KITCHEN_OVERLOADED`, `ACCEPTANCE_TIMEOUT`) | `Payment -> FAILED`, commission ₹0, notify customer |
| `PENDING_ACCEPTANCE` | `CANCELLED` | `ORDER_CANCELLED` | Customer (`customerId`) or Admin | Valid `CUSTOMER_SELF_CANCEL_REASONS_SET` or `OPS_INTERVENTION` | `Payment -> FAILED`, notify outlet |
| `ACCEPTED` | `PREPARING` | `ORDER_PREPARING_STARTED` | Restaurant (`outletId`) | Outlet active on order | Optionally initiate rider pre-matching |
| `PREPARING` | `READY_FOR_PICKUP` | `ORDER_READY_FOR_PICKUP` | Restaurant (`outletId`) | Items packed | Trigger/prioritize rider dispatch offer |
| `ACCEPTED` / `PREPARING` | `CANCELLED` | `ORDER_CANCELLED` | Restaurant (`OUTLET_CANCELLABLE`) or Admin | Structured outlet/ops reason; MFA if admin override | `Payment -> FAILED`, fault logged, notify customer/rider |
| `READY_FOR_PICKUP` | `OUT_FOR_DELIVERY` | `ORDER_OUT_FOR_DELIVERY` | Assigned Rider (`riderId`) | Active assignment accepted; rider present at pickup; `Idempotency-Key` | Lock customer/outlet edits, start delivery tracking window |
| `READY_FOR_PICKUP` | `CANCELLED` | `ORDER_CANCELLED` | Admin (`OPS_ADMIN` / `SUPER_ADMIN`) | MFA/ops justification (`OPS_INTERVENTION`) | Cancel assignment, notify outlet/customer, log fault |
| `OUT_FOR_DELIVERY` | `DELIVERED` | `ORDER_DELIVERED` | Assigned Rider (`riderId`) | **1)** Valid Delivery OTP match **2)** Exact `collectedAmountPaise === totalPayablePaise` (COD) **3)** `Idempotency-Key` | `Payment -> COLLECTED`, append `CashLedger`, increment `cashOutstandingPaise`, close assignment |
| `OUT_FOR_DELIVERY` | `CANCELLED` | `ORDER_CANCELLED` | Admin (`OPS_ADMIN` / `SUPER_ADMIN`) | Rider logged delivery failure (`CUSTOMER_UNREACHABLE` / `CUSTOMER_REFUSED_COD`) + Ops review | `Payment -> FAILED`, log rider compensation / COD risk audit |

### 6.3 Concurrency Control, Idempotency & Data Hardening

1. **Optimistic Locking (`OrderRecord.version`):** Every state transition query must assert `{ orderId, version: expectedVersion }` and atomically increment `version + 1`. Concurrent conflicting writes (for example, Customer submits cancel while Restaurant submits accept) fail cleanly on the loser with `409 Conflict` rather than corrupting state.
2. **Idempotent Retries (`ORDER_IDEMPOTENCY_TTL_SECONDS = 86_400`):** Order creation, rider pickup, and OTP+COD delivery completion validate `Idempotency-Key` so unstable island cellular links never double-create orders or double-post cash balances.
3. **Immutable `OrderEvent` Stream:** Every accepted transition appends `{ eventId, orderId, eventType, actorUserId, actorRole, previousStatus, newStatus, version, reasonCode, occurredAtIso }` atomically with the `Order` update.
4. **Phase 02 & 09 Cleanup Directives:**
   - Remove retired `outletInspectionStatus` and `outletSafetyScore` fields from `OrderRecord` (`orders.types.ts`).
   - Store Delivery OTP strictly as a salted cryptographic hash + expiry/retry counter (never expose `deliveryOtp` plaintext in restaurant/rider list payloads; show OTP only to the owning Customer and verify server-side on Rider submission).
