# BHOJORA — API Architecture & Endpoint Contracts

**Checkpoint:** `CP-01.16` — Define API architecture  
**Base Path:** `/api/v1` (HTTPS, JSON)  
**Scope:** Shared Backend REST Architecture for Gangasagar Modules A–D *(Customer, Restaurant, Delivery Partner, Administrator)*  
**Related Specs:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [ORDER_WORKFLOW.md](./ORDER_WORKFLOW.md) · [COD_AND_FINANCE.md](./COD_AND_FINANCE.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [USER_ROLES_AND_PERMISSIONS.md](../03-SECURITY-QUALITY/USER_ROLES_AND_PERMISSIONS.md)

---

## 1. Cross-Cutting Contract Standards & Request Rules

1. **Transport & Versioning:** All module APIs mount under `/api/v1` (`server/src/app.ts`) over TLS (`HTTPS`), exchanging `application/json`.
2. **Types & Precision:**
   - Timestamps strictly use UTC ISO-8601 strings (`*AtIso`).
   - All monetary amounts use **integer INR paise** (`amountPaise`, `totalPayablePaise`), computed server-side only; `FORBIDDEN_CLIENT_ORDER_OVERRIDE_FIELDS` and `FORBIDDEN_CLIENT_PAYMENT_OVERRIDE_FIELDS` are rejected (`400 Bad Request`).
   - Coordinates follow `EPSG:4326` (`lat`, `lng` fields in JSON request/query parameters; GeoJSON `[lng, lat]` in region polygon payloads).
3. **Pagination, Filtering & Sorting:** List endpoints support `?limit=` (bounded `<= 100`), cursor (`?cursor=`) or offset (`?offset=`), structured filters (`regionId`, `status`, `dateFrom`, `dateTo`), and explicit deterministic sort keys.
4. **Error Envelope (`ErrorResponse`):** Standardized structure (`{ error: { code, message, details?, requestId } }`) with consistent status codes: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` (or `404` to prevent resource enumeration), `409 CONFLICT` (`INVALID_STATE_TRANSITION`, `COD_ALREADY_COLLECTED`, `VERSION_MISMATCH`), `422 UNPROCESSABLE_ENTITY` (`OUT_OF_SERVICE_AREA`), `429 RATE_LIMITED`.
5. **Idempotency (`Idempotency-Key`):** Required header (`IDEMPOTENCY_TTL_SECONDS = 86_400`) on order placement, rider pickup confirmation, COD cash collection, refund requests, and settlement batch generation.
6. **Authorization, Isolation & Step-Up MFA:** Every non-public endpoint runs JWT authentication -> RBAC role permission check -> resource ownership guard (`customerId`, `outletIds`, `partnerId`) -> step-up MFA verification for Admin finance/config mutations (`AdminAuditLog` recorded).
7. **Rate Limiting & Abuse Guards:** Enforced on auth/OTP send (`otp`), OTP verify, delivery OTP attempts, recovery endpoints, discovery, and file uploads.

---

## 2. Authentication, Customer Profile & Addresses (`identityRouter`, `customerRouter`)

| Method & Path | Role Scope | Purpose | Key Contract Notes |
| :--- | :--- | :--- | :--- |
| `POST /auth/otp/send`, `/auth/otp/verify` | Public | Mobile OTP challenge issuance & verification | Rate-limited; hashed OTP expiry |
| `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Public / Auth | Customer, Restaurant, Rider & Admin auth lifecycle | JWT access + refresh session revocation |
| `POST /auth/forgot-password`, `/auth/recovery/*` | Public / Auth | Account recovery verification & reset | Rate-limited |
| `GET` / `PATCH /users/me` | Authenticated | View & update user profile (role-safe fields) | Self-scoped only |
| `GET` / `POST /addresses`, `PATCH` / `DELETE /addresses/:id` | `CUSTOMER` | Saved Gangasagar delivery addresses | Validates `EPSG:4326` + region lookup |

---

## 3. Gangasagar Geolocation, Regions & Discovery (`discoveryRouter`, `outletRouter`)

| Method & Path | Role Scope | Purpose | Key Contract Notes |
| :--- | :--- | :--- | :--- |
| `POST /geo/serviceability` *(or `GET /regions/resolve`)* | Public / Auth | Resolve `(lat, lng)` to active Gangasagar `DeliveryRegion` | Dual polygon + Haversine; tie-break `R2 -> R4 -> R5`; rejects inactive `Kachuberia` / `Chemaguri–Dhablat` |
| `GET /regions` | Public / Auth | List active Phase 1 regions & localities | Excludes inactive regions from customer discovery |
| `GET /restaurants`, `GET /outlets/:id`, `GET /outlets/:id/menu` | Public | Discover open, admin-approved restaurants & live menu | Excludes suspended/unapproved/closed outlets; exposes statutory FSSAI details |
| `GET /search`, `GET /categories` | Public | Keyword food/restaurant search & cuisine categories | Region-scoped results |

---

## 4. Cart, Server Quotes & Customer Orders (`cartRouter`, `pricingRouter`, `ordersRouter`)

| Method & Path | Role Scope | Purpose | Key Contract Notes |
| :--- | :--- | :--- | :--- |
| `GET /cart`, `POST /cart/items`, `PATCH` / `DELETE /cart/items/:id` | `CUSTOMER` | Single-restaurant cart management | Rejects out-of-stock or cross-outlet additions without explicit switch |
| `POST /checkout/quote` | `CUSTOMER` | Generate authoritative 600s `HMAC-SHA256` signed quote | Computes subtotal, delivery fee, platform fee, packaging, GST, coupon split in integer paise |
| `POST /orders` | `CUSTOMER` | Place Gangasagar COD (default) order | Requires `Idempotency-Key`; re-checks serviceability & stock; sets `PENDING_ACCEPTANCE` |
| `GET /orders`, `GET /orders/:id` | `CUSTOMER` | Order history & live status (`customerId` owned) | Reveals Delivery OTP **only** to owning customer when order is active |
| `POST /orders/:id/cancel` | `CUSTOMER` | Customer self-cancellation | Allowed only in `CUSTOMER_CANCELLABLE_STATUSES_SET` with valid reason & version lock |
| `GET /orders/:id/tracking` | `CUSTOMER` | Live order timeline & rider tracking (when enabled) | Masked rider contact; active delivery window only |

---

## 5. COD Payments, Cash Ledger, Refunds & Settlements (`paymentsRouter`, `financeRouter`)

| Method & Path | Role Scope | Purpose | Key Contract Notes |
| :--- | :--- | :--- | :--- |
| `GET /payments/:orderId` | Owner / Admin | View payment status (`PENDING`, `COLLECTED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, `DISPUTED`) | Scoped to order participants |
| `POST /payments/cod/collect` *(via rider completion)* | `DELIVERY_PARTNER` | Confirm COD collection upon Delivery OTP match | `Idempotency-Key` + `409 COD_ALREADY_COLLECTED`; appends `CashLedger` entry |
| `POST /refunds`, `GET /refunds/:id` | `CUSTOMER` / Admin | Request post-delivery refund claim & inspect status | `idempotencyKey` deduplication; bounded by `totalPayablePaise` |
| `POST /admin/refunds/:id/decision` | `FINANCE_ADMIN` / `OPS_ADMIN` | Approve/reject refund claim | Requires satisfied MFA + writes `AdminAuditLog` |
| `GET /settlements`, `POST /admin/settlements/reconcile` | Restaurant / Rider / Admin | Settlement history, rider COD cash handover & reconciliation | Computes discrepancy via integer paise; audit logged |
| `POST /payments/create`, `/webhooks/payments/:provider` | Disabled by Default | Optional online payment lifecycle (`onlinePaymentsEnabled: true` only) | HMAC signature + replay window (`300s`) checks |

---

## 6. Restaurant Management API (`restaurantRouter`, `outletRouter`, `catalogRouter`, `ordersRouter`)

| Method & Path | Role Scope | Purpose | Key Contract Notes |
| :--- | :--- | :--- | :--- |
| `POST /restaurant/applications`, `POST /restaurant/documents` | `RESTAURANT_OWNER` | Restaurant onboarding, geolocation & FSSAI/document upload | Files validated for type/size/checksum (`storage-scanner`); admin approval required |
| `GET /restaurant/dashboard`, `PATCH /restaurant/availability`, `/hours` | Outlet Staff/Owner | Toggle online/offline status & weekly `OperatingSlotRecord`s | Enforced across `outletIds` ownership scope |
| `POST` / `PATCH /restaurant/menu/categories`, `/menu/items`, `/stock` | Outlet Staff/Owner | Manage menu categories, items, prices, customizations & stock | Price changes do not mutate already-locked quotes |
| `GET /restaurant/orders` | Outlet Staff/Owner | Live incoming orders & outlet history | Never exposes customer private data beyond delivery instructions |
| `POST /restaurant/orders/:id/accept`, `/reject`, `PATCH .../status` | Outlet Staff/Owner | Accept (`prepTimeMinutes`), reject with reason, mark `PREPARING` / `READY_FOR_PICKUP` | Enforces `OrderRecord.version` optimistic lock (`409` on race) |
| `GET /restaurant/earnings`, `GET /restaurant/settlements` | `RESTAURANT_OWNER` / Manager | Sales, commission breakdown (`BUSINESS_RULES.md`), payouts | Strictly scoped to owning `outletId` |

---

## 7. Delivery Partner API (`deliveryRouter`)

| Method & Path | Role Scope | Purpose | Key Contract Notes |
| :--- | :--- | :--- | :--- |
| `POST /delivery/applications`, `/documents` | `DELIVERY_PARTNER` | Rider registration, vehicle docs & Gangasagar region preference | Admin approval required before dispatch eligibility |
| `PATCH /delivery/shift` | `DELIVERY_PARTNER` | Toggle `OFFLINE` / `ONLINE` availability | Blocks online switch if unapproved or cash threshold locked |
| `GET /delivery/assignments`, `POST .../accept`, `/reject` | `DELIVERY_PARTNER` | View & respond to region dispatch offers | Timeout returns order to auto/manual dispatch pool |
| `POST /delivery/assignments/:id/pickup` | `DELIVERY_PARTNER` | Confirm restaurant handoff (`OUT_FOR_DELIVERY`) | Requires `Idempotency-Key` + `OrderRecord.version` |
| `POST /delivery/assignments/:id/location` | `DELIVERY_PARTNER` | Share GPS pings during active delivery | Stored/streamed only while order is `OUT_FOR_DELIVERY` |
| `POST /delivery/assignments/:id/complete` | `DELIVERY_PARTNER` | Submit Customer **Delivery OTP** + exact COD cash collection | Atomic OTP check + `CashLedger` + `cashOutstandingPaise` + `DELIVERED` |
| `GET /delivery/earnings`, `GET /delivery/cash-ledger`, `POST /delivery/incidents` | `DELIVERY_PARTNER` | Personal payouts, COD cash balance, settlement history & delivery failure reports | Self-scoped to `partnerId` |

---

## 8. Administrator, Support & Notification API (`governanceRouter`, `supportRouter`, `notificationRouter`, `analyticsRouter`)

| Method & Path | Role Scope | Purpose | Key Contract Notes |
| :--- | :--- | :--- | :--- |
| `GET` / `PATCH /admin/customers`, `/admin/restaurants`, `/admin/riders` | Admin Scopes | Manage accounts, approve/reject/suspend restaurants & riders | Mandatory reason codes + `AdminAuditLog` |
| `GET /admin/regions`, `POST /admin/regions`, `PATCH /admin/regions/:id` | `OPS_ADMIN` / `SUPER_ADMIN` | View polygon boundaries, edit radius/centre/localities, activate regions | Kachuberia/Chemaguri remain inactive unless explicitly configured & approved |
| `GET /admin/orders`, `POST /admin/orders/:id/assign-rider`, `/cancel` | `OPS_ADMIN` / Support | Live region monitoring, manual rider assignment fallback & ops cancel | MFA for force-cancellations/overrides |
| `POST /admin/governance/proposals`, `/proposals/:id/review` | Governance / Finance | Two-person approval for platform fees, surge & zone config changes | Self-approval blocked (`proposerUserId !== reviewerUserId`) |
| `POST /support/tickets`, `/reviews`, `GET /admin/complaints` | Customer / Restaurant / Rider / Support | Order complaints, verified-order reviews, disputes (`DISPUTED`) | Verified delivered order required for customer reviews |
| `GET /notifications`, `PATCH /notifications/:id/read`, `/preferences` | Authenticated | In-app notifications history, read status & channel preferences | Self-scoped to `userId` |
| `GET /admin/analytics`, `GET /admin/audit-logs` | Admin / Auditor | Zone metrics, COD reconciliation reports & immutable audit log search | Read-only audit trail |

---

## 9. Phase 02 Deprecation & OpenAPI Synchronization

- **Retired Routers (Scheduled for Removal in Phase 02):** `inspectorRouter`, `inspectionRouter`, `safetyRouter` (`/inspections/*`, `/safety/*`), and Salt Lake `pilotRouter` routes observed in `server/src/app.ts` are **deprecated** per Part 1.3 and must not receive new Gangasagar features.
- **OpenAPI Sync Rule:** [openapi.json](./openapi.json) preserves current schema validation gates (`verify-checkpoint-03.test.js`) during Phase 01 and will be regenerated in Phase 02 (`CP-02`) and Phases 04–12 as legacy routes are removed and new Gangasagar region/COD endpoints are implemented.
