# BHOJORA — Database Migration & Transformation Plan

**Phase:** `PHASE 00` (`CP-00.08`, `CP-00.19`)  
**Policy Rule:** **No destructive database changes (collection drops or data deletion) without explicit owner approval.**

---

## 1. Current Persistence Baseline (`MongoDB + Mongoose 9.12.1`)
- `server/src/database/conventions.ts` defines `59` collections in `COLLECTION_NAMES`, enforces integer INR **paise** (`paiseField`), and validates `EPSG:4326` GeoJSON Points/Polygons (`[lng, lat]`).
- `server/src/database/indexes.ts` manages `INITIAL_DATABASE_INDEXES` (`2dsphere` on `delivery_zones.boundary`, `addresses.location`, `restaurant_outlets.location`; partial unique on `users.emailNormalized`/`phoneNormalized`; TTL on `user_sessions`, `auth_challenges`, `auth_rate_limits`, `pricing_quotes`).
- `server/src/database/seed.ts` seeds `KOLKATA` and synthetic Salt Lake / Kolkata zones.

## 2. Critical Database Bugs & Schema Gaps Identified
1. **Global `mongoose.model()` Binding Defect:** `finance.store.ts`, `promotions.store.ts`, `compliance.store.ts`, `pilot.store.ts`, and `expansion.store.ts` bind schemas via global `mongoose.model()`/`models.*` instead of `dbManager`'s managed `connection.model()`. In production (`createConnection`), these stores bypass the active database connection.
2. **Inline Schema Indexes & Ad-Hoc Collections:** `delivery.store.ts`, `support.store.ts`, `inspector.store.ts`, and `inspection.store.ts` declare `.index()` directly on schemas rather than in `indexes.ts`; `finance.store.ts` creates bespoke `finance_*` collections outside `COLLECTION_NAMES`.
3. **Hardcoded Zone Enum (`KOLKATA_ZONE_IDS`):** `salt-lake`..`north` enums block Gangasagar region IDs (`region_2_krishnanagar`, `region_4_kalibazar`, `region_5_rudranagar_bazar`) across `addresses`, `carts`, `orders`, `pricing_quotes`, `delivery_partners`, `restaurants`, and `restaurant_outlets`.
4. **Missing COD & Region Entities:** No `DeliveryRegion` center/radius/alternate-ref/overlap-priority fields, `CashLedger`, `CashSettlement`, or rider outstanding cash balance fields exist yet.

## 3. Safe Non-Destructive Migration Sequence
1. **Stage A (Phase 06 Remediation / Connection Unification):** Migrate all active `Mongoose*Store` classes to accept and bind strictly to the injected `mongoConnection`, and consolidate all collection names into `COLLECTION_NAMES` and indexes into `INITIAL_DATABASE_INDEXES`.
2. **Stage B (Additive Schema Expansion — Zero Drops):**
   - Introduce `delivery_regions` (or expand `delivery_zones` additively) with `regionId`, `centerPoint`, `radiusKm`, `eightPointBoundary` (`2dsphere`), `localityReferences`, `isActive`, `overlapPriority`, and `alternateCenterRef`.
   - Relax `zoneId` string enums to accept canonical `regionId` alongside legacy values during transition; add `regionId` and `paymentMethod` (`'COD' | 'ONLINE'`) fields additively to `restaurants`, `restaurant_outlets`, `addresses`, `carts`, `pricing_quotes`, `orders`, `payments`, and `delivery_partners`.
   - Create additive `cash_ledgers` (`CashLedger`) and `cash_settlements` (`CashSettlement`) collections + indexes.
3. **Stage C (Controlled Gangasagar Seeding):** Replace Kolkata default bootstrap seed triggers with controlled Gangasagar Phase 1 region seeding (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar` active; `Kachuberia`, `Chemaguri–Dhablat` inactive).
4. **Stage D (Owner-Approved Archival of Legacy Collections):** Keep the `12` legacy Trust/Inspection collections (`inspectors`..`appeals`) untouched in read-only archival state until the owner explicitly authorizes retention/export/drop after verified cutover.

## 4. `CP-02.11` Database Dependency Validation Matrix

| Category | Collections / Artifacts | Action Taken (`CP-02.11`) | Notes |
| --- | --- | --- | --- |
| **Active Marketplace** | `users`, `user_sessions`, `user_logins`, `auth_challenges`, `auth_rate_limits`, `customer_profiles`, `addresses`, `restaurants`, `restaurant_outlets`, `restaurant_documents`, `outlet_hours`, `menu_categories`, `menu_items`, `item_customizations`, `inventory_records`, `carts`, `orders`, `order_items`, `order_events`, `pricing_quotes`, `coupons`, `payments`, `payment_events`, `refunds`, `settlements`, `reconciliation_records`, `delivery_partners`, `delivery_assignments`, `reviews`, `complaints`, `support_tickets`, `notifications`, `audit_logs`, `idempotency_keys`, `outbox_events` | Retained | Core single-backend MongoDB collections; zero drops. |
| **Retired Index Specs & Seeds** | `idx_inspections_outlet_date_desc`, `idx_inspections_inspector_status`, `idx_safety_scores_outlet_published_desc`, `idx_checklist_templates_version_unique`, `INITIAL_INSPECTION_TEMPLATE_SEED` | Removed from active `indexes.ts` / `seed.ts` | Prevents creating new indexes/seeds for retired modules; existing Atlas collections/indexes left untouched. |
| **Retired Stores (Removed in `CP-02.05` / `CP-02.09`)** | `inspector.store.ts`, `inspection.store.ts`, `safety.store.ts`, `pilot.store.ts`, `expansion.store.ts` | Already removed | Corresponding historical MongoDB documents remain read-only archival data. |
| **Legacy Compatibility Fields** | `restaurant_outlets.{publishedSafetyScore, platformInspectionStatus}`, `COLLECTION_NAMES.{inspectors..appeals}` | Retained non-destructively | Keeps existing Atlas documents and checkpoint 10–28 tests read-compatible until approved archival cleanup. |
| **Deferred Geo Seed (Phase 04)** | `cities`, `delivery_zones` (`INITIAL_KOLKATA_CITY_SEED`, `INITIAL_KOLKATA_ZONES_SEED`) | Deferred to `CP-04.01`+ | Replaced only after owner supplies verified Gangasagar GeoJSON. |
| **Open Connection Defect** | `finance.store.ts`, `promotions.store.ts`, `compliance.store.ts` global `mongoose.model()` | Tracked for remediation | Must bind to injected `dbManager` connection in migration/hardening pass (`CP-02.12` / Phase 06+). |

## 5. `CP-02.12` Safe Non-Destructive Migration Script Usage

- Script: `server/src/database/scripts/migrate-phase02.ts` (core: `server/src/database/migrations/phase02-business-model.ts`).
- **Dry-run (default, read-only):** `npm run db:migrate:phase02 --workspace=@bhojora/server`
- **Apply additive changes (opt-in):** `npm run db:migrate:phase02 --workspace=@bhojora/server -- --apply`
- **What it changes when `--apply` is passed:**
  1. Counts legacy documents in `LEGACY_ARCHIVAL_COLLECTIONS` (`14` collections, read-only).
  2. Sets `paymentMethodDefault: 'COD'` and `phase02MigratedAt` on `restaurant_outlets` **only** where `paymentMethodDefault` is missing.
  3. Upserts one idempotent marker document (`phase02_business_model_cutover_v1`) into `policy_versions` via `$setOnInsert`.
- **Rollback note:** Purely additive; rolling back application code leaves existing fields and legacy archival records completely intact without requiring destructive reversal.

## 6. `CP-02.13` Development Database Verification Result (`2026-12-28`)

- Verified against local `MongoDB` (`127.0.0.1:27017`) using isolated scratch database `bhojora_cp0213_dev_test` (dropped cleanly after verification; zero existing or production databases touched).
- **Dry-run (`migrate-phase02.js`):** Verified zero writes (`policy_versions` count `0`, `outletsUpdated: 0`, `totalLegacyDocuments: 3`, `outletsNeedingCodDefault: 1`).
- **Apply run 1 (`migrate-phase02.js --apply`):** Verified `outletsUpdated: 1`, `policyMarkerUpserted: 1`, `destructiveOperationsExecuted: 0`, and full retention of `inspections`, `safety_scores`, `publishedSafetyScore`, and `fssaiNumber`.
- **Apply run 2 (`migrate-phase02.js --apply`):** Verified 100% idempotency (`outletsNeedingCodDefault: 0`, `outletsUpdated: 0`, `policyMarkerUpserted: 0`).
- **Indexes (`applyInitialIndexes`):** Verified `82` active indexes ensured across `34` collections with `0` retired Trust/inspection indexes created (`inspections` retained only default `_id_`).
