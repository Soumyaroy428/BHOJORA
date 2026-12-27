# BHOJORA — System Architecture & Domain Boundaries

**Checkpoint:** `CP-01.15` — Design system architecture *(Supersedes legacy Kolkata Trust/Inspection architecture; aligned with Gangasagar 4-Module Food Marketplace)*  
**Related Specs:** [PRD.md](./PRD.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [ORDER_WORKFLOW.md](./ORDER_WORKFLOW.md) · [COD_AND_FINANCE.md](./COD_AND_FINANCE.md)

---

## 1. Architectural Pattern: Modular Monolith

Per **ADR-001**, BHOJORA implements a **Modular Monolith** deployed as a cohesive Node.js/TypeScript backend (`server/`). Four Vite + React + TypeScript application modules (`client/customer-web`, `client/restaurant-web`, `client/delivery-mobile`, `client/admin-web`, sharing `client/shared/`) communicate with a single shared backend, database, authentication/RBAC layer, order engine, COD ledger, and dispatch system. Legacy `inspector-mobile` and laboratory Trust scoring modules are scheduled for removal in Phase 02.

```mermaid
flowchart TB
    subgraph Clients["Four Gangasagar Application Modules (Vite + React + TS + @bhojora/shared)"]
        CW["Module A: Customer App (client/customer-web)"]
        RW["Module B: Restaurant App (client/restaurant-web)"]
        DM["Module C: Delivery Partner App (client/delivery-mobile)"]
        AW["Module D: Admin Dashboard (client/admin-web)"]
    end

    subgraph Edge["API & Realtime Gateway"]
        API["Express REST API (/api/v1)"]
        WS["Realtime / Notification Gateway"]
    end

    subgraph Monolith["Shared Backend Modular Monolith (server/src/modules)"]
        ID["Identity & RBAC"]
        GEO["Gangasagar Geo & Discovery"]
        CAT["Restaurant, FSSAI & Menu"]
        ORD["Cart, Pricing & Orders"]
        COD["COD Payments, CashLedger & Settlements"]
        DEL["Rider Dispatch & Delivery OTP"]
        SUP["Support, Reviews & Notifications"]
        GOV["Admin Audit & Config Governance"]
    end

    subgraph Data["Persistence & Async Workers"]
        MONGO["MongoDB Atlas (Mongoose + 2dsphere)"]
        OUTBOX["Transactional Outbox / Event Queue"]
        OBJ["Object Storage (Food/KYC Docs)"]
    end

    Clients -->|HTTPS / JSON + JWT| API
    Clients <-->|Notifications / Live Status| WS
    API --> Monolith
    Monolith --> MONGO
    Monolith --> OUTBOX
    OUTBOX --> WS
    CAT --> OBJ
```

---

## 2. Backend Layering & Request Pipeline

Every HTTP call traverses a deterministic pipeline:

```text
HTTP Request -> Request ID & Logging -> Rate Limiter -> JWT/Session Auth -> RBAC & Ownership Guard -> Zod Validation -> Controller (Transport Only) -> Domain Service -> Store / Mongoose Repository -> Standardized API Response
```

### Strict Responsibilities
1. **Routes:** Mount endpoints under `/api/v1` with middleware chains.
2. **Middleware:** Authentication (`Bearer JWT` / refresh session), RBAC, resource ownership (`customerId` / `outletIds` / `partnerId`), step-up MFA checks, and Zod schema validation.
3. **Controllers:** Extract validated inputs, invoke Domain Service methods, format HTTP status codes. **Zero business logic.**
4. **Domain Services:** Enforce integer-paise math, COD invariants, Gangasagar polygon + Haversine serviceability, OTP checks, and `OrderRecord.version` optimistic locks.
5. **Repositories / Stores:** Own Mongoose collections and `2dsphere` / unique indexes strictly inside their module boundary.

---

## 3. Domain Ownership & Boundary Matrix

No two modules mutate the same collection directly. Cross-domain interactions occur via exported service interfaces or outbox events:

| Module Directory | Owned Entities / Collections | Exported Service Interface | Domain Events |
| :--- | :--- | :--- | :--- |
| `identity` | `users`, `user_sessions`, `otp_challenges`, `roles`, `permissions` | `IdentityService` (OTP/JWT auth, RBAC claims, MFA) | `UserRegistered`, `SessionRevoked` |
| `users` | `customer_profiles`, `delivery_addresses` | `CustomerService` (Profile, saved Gangasagar addresses) | `AddressUpdated` |
| `restaurants` | `restaurants`, `restaurant_outlets`, `restaurant_documents`, `outlet_hours` | `OutletService` (FSSAI docs, approval, hours, region link) | `OutletApproved`, `OutletAvailabilityChanged` |
| `catalog` | `menu_categories`, `food_items`, `food_customizations`, `stock_states` | `CatalogService` (Categories, items, stock, variants) | `MenuItemUpdated`, `ItemOutOfStock` |
| `discovery` | *Geospatial Read Projections (`2dsphere`)* | `DiscoveryService` (Gangasagar region resolution & restaurant search) | — |
| `cart` | `carts` | `CartService` (Single-restaurant cart enforcement) | — |
| `pricing` | `pricing_quotes`, `coupons`, `region_fee_configs` | `PricingService` (Authoritative integer-paise quotes, `HMAC-SHA256`) | `CouponRedeemed` |
| `orders` | `orders`, `order_items`, `order_events`, `outbox_events` | `OrderService` (9-state order lifecycle + version locking) | `OrderCreated`, `OrderAccepted`, `OrderReady`, `OrderDelivered`, `OrderCancelled` |
| `payments` | `payments`, `cash_ledger`, `cash_settlements`, `refunds`, `payout_batches`, `idempotency_keys` | `PaymentService` / `FinanceService` (COD collection, ledger, settlements) | `CodCollected`, `CashReconciled`, `RefundProcessed` |
| `delivery` | `delivery_partners`, `rider_assignments`, `delivery_tracking`, `delivery_incidents` | `DeliveryService` (Region dispatch, OTP verification, cash balance) | `RiderAssigned`, `OrderPickedUp`, `DeliveryFailed` |
| `support` | `customer_reviews`, `complaints`, `support_tickets`, `notifications` | `SupportService` / `NotificationService` (Reviews, complaints, alerts) | `TicketOpened`, `NotificationQueued` |
| `governance` | `admin_audit_logs`, `platform_configs`, `config_proposals`, `delivery_regions` | `GovernanceService` / `RegionService` (Regions, commissions, audit logs) | `RegionUpdated`, `ConfigApproved` |
| `inspections` | *(DEPRECATED — Scheduled for Phase 02 Removal)* | Legacy audit module retired per Part 1.3 | *(Retiring)* |
| `safety-profile` | *(DEPRECATED — Scheduled for Phase 02 Removal)* | Legacy Trust Card / score module retired per Part 1.3 | *(Retiring)* |

---

## 4. Transactional Outbox & COD Order Lifecycle Flow

COD collection, ledger posting, and status updates preserve strict consistency without premature collection:

```mermaid
sequenceDiagram
    autonumber
    participant C as Customer App
    participant OS as Order & Geo Engine
    participant DB as MongoDB / Store
    participant R as Restaurant App
    participant D as Delivery Partner App
    participant FIN as COD Finance & CashLedger

    C->>OS: POST /orders (COD + Idempotency-Key + Address)
    OS->>OS: Verify Region 2/4/5 + Recompute Quote (Paise)
    OS->>DB: Save Order(PENDING_ACCEPTANCE) + Payment(PENDING) + OTP Hash + OutboxEvent
    OS-->>R: Alert New Order (Outlet Room)
    R->>OS: Accept -> Preparing -> Ready for Pickup
    OS->>D: Dispatch Region-Matched Online Rider
    D->>OS: Confirm Pickup (Idempotency-Key) -> OUT_FOR_DELIVERY
    C->>D: Share 4-Digit Delivery OTP + Pay Exact COD Cash
    D->>FIN: Verify OTP + Collect COD (Idempotency-Key)
    FIN->>DB: Atomic Tx: Payment=COLLECTED + CashLedger Entry + Rider Balance + Order=DELIVERED
```

---

## 5. Gangasagar Region Serviceability & Cash Settlement Architecture

```mermaid
flowchart LR
    LOC["Customer / Outlet Lat-Lng (EPSG:4326)"] --> GEO{"Phase 1 Active Regions Only?"}
    GEO -- "Inside Kachuberia / Chemaguri (Inactive) or Outside" --> BLOCK["Block Ordering + Show Nearest Hub"]
    GEO -- "Inside Region 2 (5 km), Region 5 (10 km Hub), or Region 4 (5 km)" --> RESOLVE["Polygon + Haversine Overlap Tie-Break (R2 -> R4 -> R5)"]
    RESOLVE --> MKT["Discover Region-Approved Open Restaurants"]
    MKT --> CASH["Rider COD Cash Collected -> cashOutstandingPaise"]
    CASH --> HUB["Rudranagar / Hub Handover -> Admin MFA CashSettlement & Reconciliation"]
```

---

## 6. Data Classification & Privacy Boundaries (Part 8)

| Tier | Classification | Examples | Storage & Access Rules |
| :--- | :--- | :--- | :--- |
| **Tier 1** | Public Business & Catalog Data | Approved restaurant names, Gangasagar operating hours, menus, FSSAI licence/registration details | Unauthenticated discovery `GET` after approval |
| **Tier 2** | Scoped Operational Data | Order status transitions, prep ETAs, region fee slabs, active delivery coordinates (in-flight order only) | Authenticated RBAC + `customerId` / `outletId` / `partnerId` scoping |
| **Tier 3** | Sensitive PII *(Minimized)* | Customer phone/delivery address, rider license/vehicle docs, bank payout details | Encrypted in transit/at rest; masked in UI/logs; **no unnecessary Aadhaar collection** |
| **Tier 4** | Restricted Secrets | Password/OTP hashes, JWT signing secrets, `HMAC-SHA256` quote secret, gateway keys (when enabled) | Environment/secrets manager only; strictly omitted from logs and API payloads |

---

## 7. Failure & Coastal Connectivity Resilience

1. **Local Polygon & Haversine Fallback:** Gangasagar Phase 1 serviceability evaluates locally stored GeoJSON boundaries and Haversine centres without failing if external Google/Maps routing APIs degrade.
2. **Coastal Network Idempotency:** Order placement, rider pickup confirmation, and COD collection enforce `Idempotency-Key` (`86_400`s) and `OrderRecord.version` checks so mobile drops never duplicate orders or rider cash liabilities.
3. **Notification Delivery Retry:** Failed in-app/SMS/WhatsApp dispatches enqueue retries and raise Admin operational alerts when delivery exceeds configured SLA thresholds.
4. **Manual Admin Fallback:** If automatic rider dispatch finds no online rider in a Gangasagar region, ready orders escalate immediately to Admin (`Module D`) for manual rider assignment.
