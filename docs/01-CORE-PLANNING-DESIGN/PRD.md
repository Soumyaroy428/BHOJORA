# Product Requirements Document (PRD) — BHOJORA Gangasagar

**Document Status:** `CP-01.01` Product Scope Finalization  
**Location:** Gangasagar, South 24 Parganas, West Bengal, India  
**Timezone / Currency:** `Asia/Kolkata` (`IST`) / `INR` (stored strictly in integer paise)

---

## 1. Product Overview

Bhojora is a unified hyperlocal restaurant marketplace and local food delivery platform launching its Phase 1 operations in **Gangasagar, South 24 Parganas, West Bengal, India**.

Inspired by Zomato and Swiggy's core restaurant discovery, ordering, kitchen fulfillment, rider dispatch, and settlement workflows—and built with **original Bhojora branding**—the platform connects four role-based applications on top of a single shared backend, MongoDB database, authentication/RBAC core, order engine, Cash on Delivery (COD) ledger, and delivery system.

**Primary Payment Model:** **Cash on Delivery (COD)** is the primary supported customer payment method. Optional online payment remains architecturally supported via backend configuration and is **disabled by default** until explicitly enabled for a future milestone.

**Statutory Compliance Commitment:** Bhojora retains mandatory seller verification and Indian statutory food-business compliance—including verified restaurant **FSSAI licence/registration numbers, validity tracking, GSTIN checks, and transparent seller details**—while removing legacy third-party/platform kitchen laboratory testing, Food Trust Scores, Trust Cards, and Salt Lake pilot workflows.

---

## 2. Vision, Objectives & Geographic Scope

- Connect Gangasagar diners with verified local restaurants, sweets shops, and eateries across three active Phase 1 regions:
  1. **Region 2 — Krishnanagar** (`region_2_krishnanagar`, Centre `21.777352, 88.092519`, Radius `5 km` — Mandirtala, Phuldubi, Krishnanagar).
  2. **Region 5 — Rudranagar Bazar** (`region_5_rudranagar_bazar`, Centre `21.730000, 88.105750`, Radius `10 km` — Rudranagar Bazar, Rudranagar, Harinbari, Sagar Rural Hospital area; **Central Operational Hub**).
  3. **Region 4 — Kalibazar** (`region_4_kalibazar`, Primary Centre `21.670843, 88.078756`, Radius `5 km` — Light House More Bus Stand, Gangasagar, Kapil Muni Temple area, K1 Bus Stand area; alternate Kalibazar reference coordinates preserved as secondary reference only).
- **Overlap & Distance Resolution:** CRS `EPSG:4326`; nearest valid center calculated using **Haversine distance**, with deterministic tie-breaker fallback priority **`Region 2 -> Region 4 -> Region 5`**.
- **Deferred Phase Regions (Inactive by Default):** **Kachuberia** and **Chemaguri–Dhablat** must remain inactive until separately configured, validated, and approved.
- Equip local restaurant partners with real-time digital menus, availability controls, order preparation workflows, commission transparency, and settlement tracking.
- Equip local delivery partners with mobile-first job offers, navigation links, delivery OTP verification, COD cash collection tracking, and cash-handover settlements.
- Give Bhojora administrators complete operational governance across customers, restaurant approvals, rider approvals, orders, regions, commissions, COD reconciliation, disputes, and financial reports.

---

## 3. Target Users & Marketplace Roles

1. **Guest:** Browse serviceable Gangasagar restaurants, cuisines, public restaurant profiles (address, hours, FSSAI info, menu, customer reviews), and check serviceability by address/coordinates.
2. **Customer (`CUSTOMER`):** Register/sign in (including Mobile OTP), manage saved Gangasagar addresses, discover serviceable outlets, customize dishes, manage single-outlet cart, place COD orders (or online if enabled), track live status & delivery OTP, review completed orders, reorder, cancel within policy, and submit complaints across all orders.
3. **Restaurant Owner / Manager / Staff (`RESTAURANT_OWNER`, `RESTAURANT_MANAGER`, `KITCHEN_STAFF`):** Register partner outlets, submit FSSAI/bank/KYC documents, configure operating hours & menu catalog (categories, dishes, photos, prices, customizations, stock), accept/reject incoming orders, progress preparation (`Preparing -> Ready for Pickup`), and view sales, commissions, and settlement records.
4. **Delivery Partner (`DELIVERY_PARTNER`):** Register via OTP onboarding with identity/vehicle documents & region preference, toggle online/offline availability, accept/decline assignments, confirm restaurant pickup, navigate to customer, verify 4-digit Delivery OTP, record COD collection, track cash outstanding & handovers, and view earnings/settlement history.
5. **Support & Operations / Finance / Super Admin (`SUPPORT_AGENT`, `OPS_ADMIN`, `FINANCE_ADMIN`, `SUPER_ADMIN`):** Approve restaurants and riders, manage Gangasagar regions & boundaries, monitor live orders & manual dispatch, configure commissions/delivery charges/platform fees, reconcile COD cash collections & settlements, handle complaints/refunds, review analytics, and audit immutable admin logs.

*(Legacy roles `INSPECTOR`, `INSPECTION_REVIEWER`, and `TRUST_ADMIN` are retired under the Gangasagar marketplace model.)*

---

## 4. The Four Connected Product Modules

1. **Module A — Customer Application (`client/customer-web` + Android Capacitor shell):** Location & region validation, restaurant/dish discovery & search, restaurant detail & menu browsing, customizations, cart & server pricing, COD-first checkout, live order tracking, Delivery OTP display, reviews, all-orders complaints, support & notifications.
2. **Module B — Restaurant Management Application (`client/restaurant-web`):** Onboarding & FSSAI/document submission, profile & geolocation/region association, hours & online availability, menu/category/image/pricing/customization/stock CRUD, incoming order inbox, prep/ready workflow, sales, commissions, settlements & support.
3. **Module C — Delivery Partner Application (`client/delivery-mobile`):** OTP login & onboarding, preferred Gangasagar region, online/offline shift state, job assignment accept/decline, navigation, pickup confirmation, Delivery OTP verification, COD collection & cash-outstanding ledger, handover/settlements, delivery history & incident support.
4. **Module D — Administrator Dashboard (`client/admin-web`):** Multi-module overview, customer/restaurant/rider management & approvals, live order & dispatch intervention, region map & polygon/radius governance, commission/fee/COD settings, COD reconciliation, restaurant/rider settlements, disputes, analytics & immutable audit logs.

*(All four modules share one Express/MongoDB backend API under `/api/v1`, enforced with independent frontend route protection and backend RBAC + resource ownership checks.)*

---

## 5. Core Marketplace Feature Domains

### F01 — Identity, Profiles & Access
Mobile OTP registration & login, email/password authentication where configured, session management & token revocation, account recovery, DPDP consent management, role-based access control across 9 marketplace roles, and mandatory step-up MFA for privileged admin/finance roles.

### F02 — Gangasagar Geolocation, Regions & Discovery
GPS/manual/map-pin address selection, CRS `EPSG:4326` geospatial validation (`2dsphere` + Haversine + 8-point polygon & radius validation), Gangasagar region detection (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar` + overlap priority `2 -> 4 -> 5`), restaurant search, dish search, cuisine categories, Veg/Non-Veg filters, open/availability status, price/ETA/popularity sorting, and out-of-service-area messaging. *(No Trust Score filtering or trust rankings.)*

### F03 — Restaurant, Outlet, Compliance & Catalog Management
Restaurant onboarding, business/bank/geolocation setup, Gangasagar region association, FSSAI licence/registration and seller compliance document submission + admin approval, operating hours, availability toggle, menu categories, food items, food photography uploads, integer paise pricing, customizations, stock availability, and public restaurant profiles.

### F04 — Cart, Server Pricing & Order Lifecycle
Single-outlet cart policy, item validation, authoritative server-side price quotes (subtotal, packaging, delivery fee, configurable platform fee, taxes, discounts), COD-first checkout (plus config-gated optional online payment), idempotent order placement, strict state machine (`Pending Acceptance -> Accepted -> Preparing -> Ready for Pickup -> Picked Up -> Completed`, plus `Rejected` / `Cancelled`), append-only order events, cancellation/refund rules, and reorder.

### F05 — Cash on Delivery (COD), Payments & Settlements Engine
Genuine COD payment workflow (`PENDING`, `COLLECTED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, `DISPUTED`) where COD collection is permitted only upon valid Delivery OTP confirmation, updates `CashLedger` and rider cash outstanding balances idempotently, supports rider cash handover and Admin COD reconciliation, calculates restaurant commissions and delivery payouts, and preserves auditable settlement/refund ledgers. Optional online payment stays disabled by default (`onlinePaymentEnabled = false`).

### F06 — Rider Dispatch & Delivery Logistics
Rider onboarding, KYC/vehicle verification, admin approval, preferred Gangasagar region, online/offline availability, automated nearest/lowest-workload assignment + manual admin override, pickup confirmation, navigation handoff, Delivery OTP validation, COD collection recording, live location tracking when enabled, and incident/SOS reporting.

### F07 — Reviews, All-Orders Complaints, Support & Disputes
Verified-order customer reviews (with restaurant responses & moderation), an All-Orders Complaints Center inside the customer Orders menu supporting every order status (active, completed, cancelled, rejected), restaurant/rider support tickets, Admin complaint/dispute resolution, and refund adjustments.

### F08 — Notifications, Governance, Reporting & Platform Config
Event-driven in-app, SMS, email, and WhatsApp notifications (bilingual `en-IN` / `bn-IN`), admin approval workflows, commission & delivery-charge configuration, regional operational maps/KPIs, financial/order reports, admin audit logs, backups, and compliance oversight.

---

## 6. High-Level Multi-Module User Journeys

- **Customer:** Open Bhojora -> detect/select Gangasagar location -> validate serviceability & active region -> browse/search restaurants -> view restaurant details & menu -> customize & add to cart -> verify server quote & select COD -> place order -> track live status & share Delivery OTP -> receive food & pay cash -> review / reorder / raise support complaint if needed.
- **Restaurant:** Register -> upload FSSAI & business documents -> receive Admin approval & region binding -> configure hours & menu -> receive incoming order -> accept or reject with reason -> mark preparing & ready -> hand over to assigned rider -> track sales, commissions & settlements.
- **Delivery Partner:** Register via OTP -> upload identity/vehicle documents & select region -> receive Admin approval -> go online -> accept assignment -> navigate & confirm pickup -> navigate & deliver -> verify customer Delivery OTP & collect COD cash -> track cash outstanding & handovers -> view earnings & settlements.
- **Administrator:** Authenticate with MFA -> monitor live Gangasagar overview & map -> approve restaurants & riders -> manage active regions -> oversee orders & manual assignments -> configure commissions/fees -> reconcile rider COD cash -> process restaurant/rider settlements -> resolve disputes & review audit logs.

---

## 7. Core Business & Integrity Rules

1. **Server Financial Authority:** All subtotals, discounts, delivery charges, platform fees, taxes, commissions, and payable amounts are computed server-side in integer **INR paise**; client-submitted totals are never trusted.
2. **Idempotency & Concurrency:** Order creation, COD collection, cash handover, refunds, and settlements enforce idempotency keys and atomic transactions/locks to prevent duplicates.
3. **Genuine COD State Integrity:** COD may never be marked `COLLECTED` on order acceptance or pickup; collection requires a valid Delivery OTP check upon delivery.
4. **No Fake Availability or Assignments:** Never mark out-of-region addresses serviceable, never assign inactive/offline riders, and never display fake rider tracking or synthetic payment success in production.
5. **Geospatial Truth:** Active serviceability derives from configured Gangasagar centers, radii, and polygons (`Region 2 -> Region 4 -> Region 5` overlap priority); never invent coordinates or activate `Kachuberia` / `Chemaguri–Dhablat` without explicit approval.
6. **Mandatory Legal Compliance Without Trust-Product Clutter:** Retain statutory FSSAI licence/registration verification and required e-commerce FBO seller disclosures while excluding deprecated Food Trust Scores, Trust Cards, and laboratory-testing workflows.

---

## 8. Non-Functional Requirements

- **Mobile-First Responsive UX:** Consistent original Bhojora design system across desktop, tablet, and low-bandwidth mobile devices in Gangasagar with explicit loading, empty, error, offline, and confirmation states.
- **Security & Data Privacy:** Mobile OTP expiry & rate limiting, RBAC + strict resource ownership isolation, PII minimization (masked customer/partner phones & KYC identifiers), XSS/CSRF/NoSQL-injection guards, strict CSP/CORS headers, and immutable admin/financial audit logs.
- **Reliability & Performance:** Target <500 ms p95 API latency on core read queries, MongoDB `2dsphere` geospatial indexing, transaction/retry safety, and documented backup & recovery procedures.

---

## 9. Phase 1 MVP Acceptance Criteria

Bhojora Gangasagar Phase 1 is complete only when end-to-end verification passes across all three active regions (`Region 2`, `Region 4`, `Region 5`):
1. Customers in serviceable Gangasagar locations register/sign in via OTP, discover approved restaurants, place **COD** orders accurately, track live status, and complete handovers using the **Delivery OTP**.
2. Approved restaurants accept orders, update kitchen statuses (`Preparing -> Ready`), manage menus/availability, and inspect accurate commission/settlement records.
3. Approved riders receive region-matched assignments, confirm pickups, validate Delivery OTPs, record COD cash collections updating their `CashLedger`, and reconcile cash handovers.
4. Administrators manage regions (`Kachuberia` & `Chemaguri–Dhablat` verified inactive), approve onboarding queues, manually intervene in dispatch/orders when needed, configure fees/commissions, and reconcile COD cash across all four connected apps using real shared backend data.

---

## 10. Explicitly Out of Scope for Phase 1 Launch

- Bhojora Food Trust Scores, customer Trust Cards, SHA-256 physical Trust QR badges, independent kitchen inspection checklists, and restaurant laboratory testing/booking.
- Salt Lake / Kolkata pilot configurations, legacy 15 km Kolkata graph corridors, and unapproved expansion regions (`Kachuberia` and `Chemaguri–Dhablat` remain inactive until separately configured and approved).
- Multi-restaurant single cart, stored-value wallets, grocery delivery, automated AI scoring decisions, and enabled-by-default online payment checkouts.
