# BHOJORA — Old-to-New Business Model Mapping (Food Trust -> Gangasagar Marketplace)

**Phases:** `PHASE 00` (`CP-00.14`, `CP-00.15`, `CP-00.17`) · `PHASE 02` (`CP-02.02` Verified Obsolete Module Register)

---

| Domain | Old Model (Food Trust & Kolkata Pilot) | New Model (Gangasagar Hyperlocal Marketplace) | Phase Action |
| :--- | :--- | :--- | :--- |
| **Core Product** | Hygiene audit platform with Trust Scores, Trust Cards, SHA-256 QR verification badges, Salt Lake pilot. | Restaurant discovery, food ordering, restaurant panel, rider delivery & Admin console using Bhojora original branding. | **Phase 01–02** |
| **Geography & Zones** | `KOLKATA_SERVICE_BOUNDS` (`22.3–22.85° N`, `88.1–88.7° E`), 5 Kolkata zones (`salt-lake`, `central`, `new-town`, `south`, `north`), 15 km arterial graph. | Gangasagar (`EPSG:4326`): `region_2_krishnanagar` (`5 km`), `region_5_rudranagar_bazar` (`10 km` hub), `region_4_kalibazar` (`5 km` + alternate center); `Kachuberia` & `Chemaguri–Dhablat` inactive; Haversine nearest-center overlap resolution (`2 -> 4 -> 5`). | **Phase 04** |
| **Compliance vs Trust** | Physical inspector workflow (`inspector`, `inspection`, `safety`, `inspector-mobile`), `TrustBadge`, `verifiedOnly` filter, `publishedSafetyScore` rank. | Remove Trust Score, Trust Cards/QR, `inspector-mobile`, and audit checklists. **Preserve statutory FSSAI licensing/registration, GSTIN & Admin document approval**. | **Phase 02** |
| **Restaurant Eligibility** | `outlet.platformInspectionStatus === 'SUSPENDED'` blocks cart, pricing, and checkout. | Operational marketplace status (`ACTIVE` / `SUSPENDED`), approved onboarding, valid FSSAI expiry, operating hours, region match. | **Phase 02** |
| **Payment Architecture** | Sandbox online payment only (`UPI`, `CARD`, `NETBANKING`); payment capture triggers `CONFIRMED`. | **Cash on Delivery (COD) primary** (`PENDING -> COLLECTED` upon OTP); secondary online payment disabled by default behind platform config flag. | **Phase 06, 09, 11** |
| **Financial Ledger** | General `finance_ledger_entries`, `settlement_batches`, `partner_earnings`; zero rider cash ledgering. | Retain server-authoritative INR paise math + add `CashLedger`, rider outstanding cash balance, cash handover, Admin COD reconciliation, commissions & delivery fee config. | **Phase 11–12** |
| **Roles & Permissions** | 12 roles including `INSPECTOR`, `INSPECTION_REVIEWER`, `TRUST_ADMIN` (`inspection:*`, `safety:score:publish`). | 9 marketplace roles (`CUSTOMER`, `RESTAURANT_OWNER`, `RESTAURANT_MANAGER`, `KITCHEN_STAFF`, `DELIVERY_PARTNER`, `SUPPORT_AGENT`, `OPS_ADMIN`, `FINANCE_ADMIN`, `SUPER_ADMIN`). | **Phase 02 & 05** |
| **App Routing** | State modals & tabs across single-entry SPAs (`/` only). | Role-scoped URL routes (`/restaurants`, `/restaurant/:slug`, `/cart`, `/checkout`, `/orders/:orderId`, `/restaurant-panel/*`, `/delivery/*`, `/admin/*`) with server + client guards. | **Phase 03, 05–08, 12** |

---

## 2. Verified Obsolete Module Removal & Preservation Register (`CP-02.02`)

Audited across `server/src/`, `client/`, and `client/shared/contracts/` prior to code removal in `CP-02.03`–`CP-02.10`.

### 2.1 Obsolete Standalone Backend Modules & Contracts (`CP-02.04`, `CP-02.05`, `CP-02.09`)

| Target Checkpoint | Target Path(s) | Legacy Responsibility | Phase 02 Action |
| :--- | :--- | :--- | :--- |
| `CP-02.04` / `02.05` | `server/src/modules/inspection/*` (`routes`, `service`, `store`, `types`) | Lab/hygiene inspection scheduling, checklists, photo evidence, reviewer approval | Unmount router, extract any needed shared refs, archive/remove |
| `CP-02.05` | `server/src/modules/inspector/*` (`routes`, `service`, `store`, `types`) | Inspector onboarding, geofenced login, duty assignments | Unmount router, remove inspector workflows |
| `CP-02.04` | `server/src/modules/safety/*` (`routes`, `service`, `types`) | Food Trust Score calculation (`0–100`), public Trust Cards, critical violation score overrides, public QR verification, safety appeals | Decouple & remove Trust Score / Trust Card engine |
| `CP-02.09` | `server/src/modules/pilot/*` (`routes`, `service`, `store`, `types`) | Salt Lake launch metrics & pilot corridor telemetry | Replace/retire Salt Lake operational assumptions |
| `CP-02.03`–`02.05` | `client/shared/contracts/inspector.ts`, `inspection.ts`, `safety.ts`, `pilot.ts` (+ `index.ts` exports) | Shared DTOs for Inspector, Inspection, Trust Safety & Salt Lake Pilot | Deprecate & remove after dependent consumers migrate |

### 2.2 Obsolete Standalone Client Workspace (`CP-02.03` / `CP-02.08`)

| Target Checkpoint | Target Path(s) | Legacy Responsibility | Phase 02 Action |
| :--- | :--- | :--- | :--- |
| `CP-02.03` / `02.08` | `client/inspector-mobile/*` + `package.json` workspace entry | Dedicated Inspector field app | Retire workspace cleanly once `verify-repo-structure` checks update |

### 2.3 Cross-Cutting UI Trust Card, Score & Filter Hooks (`CP-02.03`, `CP-02.06`, `CP-02.08`)

| App Surface | File(s) Identified | Legacy Feature(s) to Remove / Refactor | Retain Cleanly |
| :--- | :--- | :--- | :--- |
| **Customer (`Module A`)** | `client/customer-web/src/components/TrustProfileDialog.tsx`, `PillarsSection.tsx`, `PilotInfoDialog.tsx` | Trust Card / QR Badge modal, 4 Trust Pillars section, Salt Lake pilot explainer | Marketplace brand story, complaint submission & kitchen gallery |
| **Customer (`Module A`)** | `KitchenDiscovery.tsx`, `data/kitchens.ts`, `HeroSection.tsx`, `Header.tsx`, `Footer.tsx`, `OutletMenuDialog.tsx`, `CustomerOrdersDialog.tsx`, `CartCheckoutDialog.tsx`, `App.tsx`, `types/domain.ts`, `lib/restaurantProfileHelpers.ts` | `verifiedOnly` / `safetyScore` filters, Trust rank sorting, Trust badges on cards/headers/footers | Restaurant discovery, cuisines, search, cart/checkout, order complaints, kitchen gallery |
| **Restaurant (`Module B`)** | `client/restaurant-web/src/App.tsx`, `components/RestaurantOnboardingPanel.tsx`, `OutletZonesPanel.tsx` | Displayed Trust Score cards & Salt Lake corridor names | **FSSAI number/document submission**, GSTIN, bank payout & operating hours |
| **Admin (`Module D`)** | `client/admin-web/src/App.tsx`, `components/InspectionReviewerQueue.tsx`, `AiReviewDashboard.tsx`, `OnboardingReviewQueue.tsx`, `SupportOperationsDashboard.tsx`, `AdminGovernanceDashboard.tsx` | Inspection reviewer queue, AI photo safety review, Trust-violation queue labels | Restaurant/Rider approval queues (`FSSAI` / vehicle docs), complaints & governance |

### 2.4 Cross-Cutting Server Business Logic & Salt Lake Hooks (`CP-02.04`, `CP-02.06`, `CP-02.07`, `CP-02.09`, `CP-02.10`)

| Target Checkpoint | File(s) Identified | Obsolete Logic to Remove / Migrate | Preservation Boundary (`CP-02.10`) |
| :--- | :--- | :--- | :--- |
| `CP-02.04` / `02.06` | `server/src/modules/discovery/discovery.service.ts`, `discovery.types.ts`, `client/shared/contracts/discovery.ts` | `verifiedOnly`, `publishedSafetyScore`, `minSafetyScore` sorting/filtering | Keep location-aware cuisine, dish, open-now discovery & pagination |
| `CP-02.04` | `server/src/modules/orders/*`, `pricing/*`, `cart/*` | `outletInspectionStatus`, `outletSafetyScore` checkout/cart gates & quote snapshots | Keep marketplace `ACTIVE` / `APPROVED` outlet gates & integer-paise HMAC quotes |
| `CP-02.07` | `server/src/modules/notifications/notifications.types.ts`, `notifications.routes.ts` | `INSPECTION_COMPLETED` template (`score/100`), hygiene wording in `OUTLET_SUSPENDED` | Retain OTP, order lifecycle, COD & bilingual (`en-IN`/`bn-IN`) templates |
| `CP-02.04` / `02.05` | `server/src/modules/rbac/rbac.policy.ts`, `rbac.store.ts`, `rbac.routes.ts`, `client/shared/contracts/rbac.ts` | `INSPECTOR`, `INSPECTION_REVIEWER`, `TRUST_ADMIN` roles & `inspection:*` / `safety:*` permissions | Keep the 9 Gangasagar marketplace roles (`CP-01.03`) |
| `CP-02.04` | `server/src/modules/analytics/*`, `support/*`, `ai/*`, `governance/*` | Audit/safety score KPIs, lab-inspection complaints prioritization, AI inspection scoring | Keep order/revenue KPIs, general customer complaints, audit logs |
| `CP-02.09` | `server/src/modules/outlet/outlet.geo.ts`, `customer/customer.types.ts`, `config/env.ts`, `database/seed.ts`, `contracts/delivery.ts` | `KOLKATA_SERVICE_BOUNDS`, Salt Lake/Park St zone seeds, `DEFAULT_CITY_CODE='KOLKATA'` | Keep `Asia/Kolkata` timezone & `INR` currency |
| `CP-02.10` (**RETAIN**) | `server/src/modules/restaurant/*`, `compliance/*`, `contracts/restaurant.ts` | Strip only `platformInspectionStatus` / `publishedSafetyScore` fields | **Retain FSSAI licence/registration verification, expiry alerts, GSTIN & seller details** |

### 2.5 Test & Contract Synchronization Dependency (`CP-02.11`–`CP-02.14`)

- Updating/removing the modules above affects existing legacy checkpoint assertions (`verify-repo-structure.test.js`, `verify-checkpoint-01..38.test.js`, `openapi.json`) and Mongoose collections (`database/indexes.ts`, `database/conventions.ts`); every change executes sequentially per checkpoint with full verification and **zero destructive DB drops without explicit owner approval**.

---

## 3. Phase 02 Transformation Ledger (`CP-02.01`–`CP-02.15`)

All 14 execution checkpoints (`CP-02.01`–`CP-02.14`) are completed, verified, approved by the project owner, and committed locally on `main` (NOT pushed to `origin`).

| Checkpoint | Local Commit | Summary |
| :--- | :--- | :--- |
| `CP-02.01` | `d1d905c` | Added Gangasagar marketplace business config (`COD` primary, `onlinePaymentsEnabled: false` default, Phase 1 regions & tie-break priority). |
| `CP-02.02` | `d1bf6f9` | Completed verified obsolete module removal & FSSAI preservation register (§2 above). |
| `CP-02.03` | `c600993` | Removed `TrustProfileDialog.tsx` & `qrCode.ts`; added `RestaurantProfileDialog.tsx`. |
| `CP-02.04` | `2e8d69d` | Removed Trust Score publishing/scoring logic across discovery, RBAC (`410`), analytics, performance & AI adapter. |
| `CP-02.05` | `32236f6` | Removed `server/src/modules/{inspection,inspector,safety}/`, unmounted APIs, stripped 7 retired paths from `openapi.json`, removed `verify-checkpoint-21..24`. |
| `CP-02.06` | `eca2f5b` | Removed `verifiedOnly`, `minSafetyScore`, `safetyStatus`, `sort: 'safety_score'`, and `verified-90-plus` filters across shared contracts, server & `customer-web`. |
| `CP-02.07` | `daecda9` | Removed `INSPECTION_COMPLETED` template & `TRUST_ADMIN` notification role checks; updated `OUTLET_SUSPENDED` & `ORDER_CANCELLED` to COD-first `en-IN`/`bn-IN` copy. |
| `CP-02.08` | `5e7b9ba` | Removed `PillarsSection.tsx`, `PilotInfoDialog.tsx`, `InspectionReviewerQueue.tsx`, `client/inspector-mobile/` workspace, and Trust/audit UI copy across web apps; routed location triggers to `LocationPermissionSheet`. |
| `CP-02.09` | `3cbd7eb` | Defaulted `DEFAULT_CITY_CODE` to `GANGASAGAR`; removed `modules/{pilot,expansion}` & `verify-checkpoint-37..38`; updated `delivery-mobile` copy to Gangasagar regions & COD handover. |
| `CP-02.10` | `a6779da` | Preserved FSSAI 14-digit & GSTIN 15-char validation, statutory officers & seller disclosures; removed `CHK_INSPECT_007` (`INSPECTOR_ACCREDITATION`) and synced `FSSAI_SEPARATION_NOTICE`. |
| `CP-02.11` | `1d33dc0` | Removed 4 obsolete index specs (`inspections`, `safety_scores`, `checklist_templates`) from `indexes.ts` and `INITIAL_INSPECTION_TEMPLATE_SEED` from `seed.ts`; documented dependency matrix in `DATABASE_MIGRATION_PLAN.md` §4. |
| `CP-02.12` | `c90d278` | Added safe, additive, dry-run-by-default `phase02-business-model.ts` migration, `migrate-phase02.ts` CLI (`db:migrate:phase02`), and `verify-phase02-migration.test.js`. |
| `CP-02.13` | `2e22c3b` | Verified `migrate-phase02.js` dry-run, `--apply`, idempotency, and `applyInitialIndexes` (`82` active indexes, `0` retired) against local MongoDB scratch DB `bhojora_cp0213_dev_test`. |
| `CP-02.14` | `a87eba7` | Full regression verification passed: Prettier, typecheck (6 workspaces), build (5 targets), secret scan (`498` files), `40/40` test suites, and negative retired-reference scan. |
| `CP-02.15` | Committed | Finalized this removed/retained/deferred transformation ledger and closed Phase 02 Gate. |

### 3.1 Removed vs Retained vs Deferred Summary

- **Removed:** Trust Card / QR badge modal (`TrustProfileDialog.tsx`, `qrCode.ts`), `PillarsSection.tsx`, `PilotInfoDialog.tsx`, `InspectionReviewerQueue.tsx`, `client/inspector-mobile/` workspace, `modules/{inspection,inspector,safety,pilot,expansion}/`, `INSPECTION_COMPLETED` notification template, `CHK_INSPECT_007` (`INSPECTOR_ACCREDITATION`), `INITIAL_INSPECTION_TEMPLATE_SEED`, 4 obsolete index specs, Trust/safety discovery filters & scoring logic, Salt Lake hub copy in `delivery-mobile`, and tests `verify-checkpoint-21..24, 37, 38`.
- **Retained (Active):** Auth/OTP/email recovery & RBAC, customer profiles/saved addresses/orders/complaints/restaurant profile & kitchen gallery, cart/pricing/integer-paise quotes, COD-first business config (`GANGASAGAR`), statutory FSSAI/GSTIN/officer compliance, delivery graph, notifications (`en-IN`/`bn-IN`), finance/analytics/AI advisory/governance/privacy/security, and non-destructive MongoDB migration tooling.
- **Deferred (Explicitly Tracked):**
  - `outlet.geo.ts`, `KolkataZoneId`, `seed.ts` geo fixtures & `deliveryGraph.ts` → **Phase 04** (pending owner-supplied Gangasagar GeoJSON).
  - Residual `TRUST_ADMIN` role allow-lists in RBAC/routes → **Phase 05** (Auth & Authorization refactoring).
  - Global `mongoose.model()` binding defect in `finance.store.ts`, `promotions.store.ts`, `compliance.store.ts` → **Phase 06+** hardening.
  - Formal legal verification of Bhojora's e-commerce FBO & FSSAI obligations → **Phase 17 (`CP-17.13`)**.
  - Minor CSS comment mentioning `PilotInfoDialog` in `client/customer-web/src/styles/app.css:3210` → **Phase 03** styling cleanup.
  - Pre-existing `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` ESLint/Prettier issue (out of scope).
  - `14` legacy MongoDB collections (`inspectors`..`appeals`, `pilotcohorts`, `foundersignoffs`) remain read-only archival data; **zero collections dropped**.
