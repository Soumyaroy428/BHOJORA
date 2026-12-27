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
