# BHOJORA — End-to-End Ordering Workflow

**Checkpoint:** `CP-01.08` — Define end-to-end ordering workflow  
**Scope:** Gangasagar Hyperlocal Food Ordering & Delivery Platform (`Modules A–D`)  
**Related Specs:** [PRD.md](./PRD.md) · [USER_JOURNEYS.md](./USER_JOURNEYS.md) · [USER_ROLES_AND_PERMISSIONS.md](../03-SECURITY-QUALITY/USER_ROLES_AND_PERMISSIONS.md)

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
4. **Sequential Checkpoints Dependency:**
   - Financial & Commission Rules -> `CP-01.09`, `CP-01.10`, `CP-01.11`
   - Cancellation & Refund Policy -> `CP-01.12`
   - Serviceability Matrix -> `CP-01.13`
   - Formal Order State Machine -> `CP-01.14`
