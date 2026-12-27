# BHOJORA — Database Design & Entity Relationships

**Checkpoint:** `CP-01.17` — Define database relationships *(Gangasagar 25-Entity Marketplace Model)*  
**Engine:** MongoDB Atlas + Mongoose (`strict: true`, `timestamps: true` UTC, integer paise)  
**Related Specs:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [DATABASE_MIGRATION_PLAN.md](./DATABASE_MIGRATION_PLAN.md) · [COD_AND_FINANCE.md](./COD_AND_FINANCE.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md)

---

## 1. Database Strategy & Schema Conventions

- **Engine & Referencing:** MongoDB + Mongoose. Independently managed aggregate roots use explicit ID references (`customerId`, `outletId`, `regionId`, `partnerId`, `orderId`, `paymentId`); bounded snapshots (`itemsSnapshot`, `addressSnapshot`, immutable order pricing breakdown) embed inside the parent document so later catalog or rate edits never mutate historical orders.
- **Currency Precision:** Every monetary attribute uses integer INR paise (`paiseField()`), validating non-negative safe integers.
- **Timestamps & Concurrency:** All documents call `applyBaseSchemaConventions()` (`timestamps: true` UTC, `strict: true`, `versionKey: false`); `orders` uses explicit optimistic CAS `version` fields.
- **Geospatial Coordinate Order:** Coordinates use `EPSG:4326`; GeoJSON structures (`createGeoPointSubSchema()`, `createGeoPolygonSubSchema()`) strictly store `[longitude, latitude]` with `2dsphere` indexes.
- **Append-Only Ledgers:** `order_events`, `payment_events`, `cash_ledger`, `outbox_events`, and `admin_audit_logs` enforce `{ appendOnly: true }` (blocking in-place `updateOne`/`deleteOne`).

---

## 2. Gangasagar Entity-Relationship Diagram (Part 6.1)

```mermaid
erDiagram
    USER ||--o| CUSTOMER_PROFILE : "1:1 (customer)"
    USER ||--o| RESTAURANT : "1:N (owner/staff)"
    USER ||--o| DELIVERY_PARTNER : "1:1 (rider)"
    CUSTOMER_PROFILE ||--o{ DELIVERY_ADDRESS : "1:N saved locations"
    DELIVERY_REGION ||--o{ DELIVERY_ADDRESS : "resolves regionId"
    DELIVERY_REGION ||--o{ RESTAURANT : "serves regionId"
    DELIVERY_REGION ||--o{ DELIVERY_PARTNER : "preferred regionId"
    RESTAURANT ||--o{ RESTAURANT_DOCUMENT : "1:N FSSAI & KYC"
    RESTAURANT ||--o{ RESTAURANT_MENU_CATEGORY : "1:N categories"
    RESTAURANT_MENU_CATEGORY ||--o{ FOOD_ITEM : "1:N menu items"
    FOOD_ITEM ||--o{ FOOD_CUSTOMIZATION : "1:N add-ons/variants"
    CUSTOMER_PROFILE ||--o| CART : "1:1 single-outlet active cart"
    RESTAURANT ||--o{ ORDER : "fulfills"
    CUSTOMER_PROFILE ||--o{ ORDER : "places"
    ORDER ||--|{ ORDER_ITEM : "1:N line snapshots"
    ORDER ||--o{ ORDER_EVENT : "1:N immutable log"
    ORDER ||--|| PAYMENT : "1:1 COD / optional online"
    ORDER ||--o| RIDER_ASSIGNMENT : "active/historical dispatch"
    DELIVERY_PARTNER ||--o{ RIDER_ASSIGNMENT : "executes"
    RIDER_ASSIGNMENT ||--o{ DELIVERY_TRACKING : "1:N ephemeral pings"
    PAYMENT ||--o{ CASH_LEDGER : "1:N cash movements"
    DELIVERY_PARTNER ||--o{ CASH_LEDGER : "tracks cash balance"
    DELIVERY_PARTNER ||--o{ CASH_SETTLEMENT : "1:N handover batches"
    RESTAURANT ||--o{ COMMISSION : "outlet fee rules/entries"
    ORDER ||--o| CUSTOMER_REVIEW : "0:1 verified review"
    ORDER ||--o{ SUPPORT_TICKET : "0:N complaints/disputes"
    USER ||--o{ NOTIFICATION : "1:N alerts"
    USER ||--o{ ADMIN_AUDIT_LOG : "actor trail"
```

---

## 3. Canonical 25-Entity Relationship Mapping (Part 6.1)

| # | Logical Entity | Target Collection (`conventions.ts`) | Key Relationships & Foreign Keys | Cardinality / Integrity Rule |
| :--- | :--- | :--- | :--- | :--- |
| **1** | `User` | `users` | `userId`, normalized email/phone, `roles[]`, `mfaEnabled` | Root identity for all 4 modules |
| **2** | `CustomerProfile` | `customer_profiles` | `userId -> users` (`unique`), COD abuse risk flags, erasure state | `1:1` per customer user |
| **3** | `Restaurant` | `restaurants` (+ `restaurant_outlets`, `outlet_hours`) | `ownerUserId -> users`, `regionId -> delivery_regions`, `location` (`2dsphere`), FSSAI meta | Each outlet binds to an active Gangasagar `regionId` |
| **4** | `RestaurantDocument` | `restaurant_documents` | `restaurantId -> restaurants`, `isPublic: false`, `fssaiExpiryIso` | Private compliance/FSSAI vault (`1:N`) |
| **5** | `RestaurantMenuCategory` | `menu_categories` | `outletId -> restaurants` (`outletIds`), `sortOrder` | Outlet-scoped menu sections (`1:N`) |
| **6** | `FoodItem` | `menu_items` | `outletId -> restaurants`, `categoryId -> menu_categories`, `pricePaise`, `isAvailable` | Belongs to one outlet & category (`N:1`) |
| **7** | `FoodCustomization` | `item_customizations` | `menuItemId -> menu_items`, option groups, delta `pricePaise` | Child options per food item (`N:1` or bounded embed) |
| **8** | `DeliveryRegion` | `delivery_regions` | `regionId` (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar`), `center`, `radiusKm`, `boundary` (`2dsphere`), `isActive`, `alternateCenter` | Authoritative Gangasagar region definitions (`Kachuberia` / `Chemaguri` stay `isActive: false`) |
| **9** | `DeliveryAddress` | `addresses` | `customerId -> users`, `regionId -> delivery_regions`, `location` (`2dsphere`) | Customer saved addresses (`N:1`) |
| **10** | `Cart` | `carts` | `customerId -> users` (`unique`), `outletId -> restaurants` | Strict single-outlet cart invariant (`1:1`) |
| **11** | `Order` | `orders` | `customerId`, `outletId`, `regionId`, `quoteId` (`unique`), `paymentId`, hashed `deliveryOtp`, `version` | Authoritative state machine root + optimistic lock |
| **12** | `OrderItem` | `order_items` | `orderId -> orders`, `menuItemId -> menu_items`, frozen unit price & customizations | Immutable snapshot of ordered dishes (`N:1`) |
| **13** | `OrderEvent` | `order_events` | `orderId -> orders`, `actorUserId`, `previousStatus`, `newStatus`, `version` | Append-only audit log of transitions (`1:N`) |
| **14** | `Payment` | `payments` | `orderId -> orders` (`unique`), `customerId`, `method` (`COD` default), `status`, `collectedAtIso` | `1:1` primary financial payment record per order |
| **15** | `CashLedger` | `cash_ledger` | `riderId -> delivery_partners`, `orderId -> orders`, `paymentId -> payments`, `settlementId`, `entryType`, `amountPaise`, `balanceAfterPaise` | Append-only cash debit/credit ledger; prevents double COD collection |
| **16** | `CashSettlement` | `cash_settlements` (+ `payout_batches`) | `riderId -> delivery_partners`, `outletId -> restaurants`, `reconciledByAdminId -> users`, `expectedPaise`, `actualDepositedPaise`, `discrepancyPaise` | Dual-party cash handover & settlement batches |
| **17** | `DeliveryPartner` | `delivery_partners` | `userId -> users` (`unique`), `preferredRegionId -> delivery_regions`, `shiftStatus`, `cashOutstandingPaise`, masked vehicle/KYC refs | `1:1` rider operational profile |
| **18** | `RiderAssignment` | `delivery_assignments` | `orderId -> orders`, `riderId -> delivery_partners`, `regionId -> delivery_regions`, `status`, `acceptedAtIso` | Tracks dispatch offers, timeouts, reassignments (`N:1` history, max 1 active per order) |
| **19** | `DeliveryTracking` | `delivery_location_events` | `assignmentId -> delivery_assignments`, `orderId`, `location` (`2dsphere`), `recordedAtIso` | Short-retention TTL GPS pings active only during `OUT_FOR_DELIVERY` |
| **20** | `Commission` | `commissions` (+ rate config) | `outletId -> restaurants` (optional), `regionId -> delivery_regions` (optional), `rateBps`, per-order ledger refs | Governs outlet/region/default commission percentages & deductions |
| **21** | `Discount` | `coupons` (+ `discounts`) | `code` (`unique`), `discountType`, `platformShareBps`, `restaurantShareBps`, `validUntil` | Promo eligibility & funding split |
| **22** | `CustomerReview` | `reviews` | `orderId -> orders` (`unique`), `customerId`, `outletId`, `rating` | Verified delivered-order constraint (`1:1` per order) |
| **23** | `Notification` | `notifications` | `userId -> users`, `channel` (`IN_APP`/`SMS`/`WHATSAPP`), `status`, `readAtIso` | Multi-channel notification log & inbox (`N:1`) |
| **24** | `SupportTicket` | `support_tickets` (+ `complaints`) | `createdByUserId`, `orderId` (optional), `paymentId` (optional), `category`, `status` | Complaints, COD disputes, delivery escalations |
| **25** | `AdminAuditLog` | `audit_logs` | `actorUserId`, `actorRole`, `action`, `resourceType`, `resourceId`, `reason` | Append-only governance/finance/approval trail |

---

## 4. Critical Indexes & Phase 02 Archival Boundary

### 4.1 Core & Gangasagar Indexes (`indexes.ts`)
- **Identity:** Partial unique `emailNormalized` and `phoneNormalized` on `users`; TTL `expiresAt` on `user_sessions` and `auth_challenges`.
- **Gangasagar Geo (`2dsphere`):** `delivery_regions` (`regionId` unique, `isActive + boundary: '2dsphere'`), `restaurant_outlets` (`outletId` unique, `regionId + status`, `location: '2dsphere'`), `addresses` (`customerId + isDefault`, `location: '2dsphere'`).
- **Catalog & Orders:** `menu_items` (`outletId + isAvailable + categoryId`), `carts` (`customerId` unique), `orders` (`quoteId` unique, `customerId + createdAt: -1`, `outletId + status + createdAt: -1`, `regionId + status`), `order_items` (`orderId`).
- **COD Ledger & Operations:** `payments` (`orderId` unique), `cash_ledger` (`riderId + createdAt: -1`, unique `orderId + entryType` where applicable), `delivery_assignments` (`riderId + status`, unique active assignment per `orderId`), `idempotency_keys` (`operation + key` unique + 24h TTL), `audit_logs` (`actorUserId + createdAt: -1`, `resourceType + resourceId + createdAt: -1`).

### 4.2 Legacy Collection Archival (Phase 02 Non-Destructive Plan)
- Existing legacy Trust/Inspection collections (`inspectors`, `inspector_authorizations`, `inspection_assignments`, `inspections`, `checklist_templates`, `checklist_results`, `inspection_evidence`, `inspection_reviews`, `safety_scores`, `safety_events`, `corrective_actions`, `appeals`) and Salt Lake `delivery_zones` are **deprecated** per [DATABASE_MIGRATION_PLAN.md](./DATABASE_MIGRATION_PLAN.md).
- **Zero Destructive Drops Without Approval:** Phase 01 writes no database mutations; Phase 02 preserves historical records safely or archives them only with explicit owner approval.

---

## 5. Reference Document Shapes (Phase 1 Gangasagar)

### `DeliveryRegion` (`region_5_rudranagar_bazar`)
```json
{
  "regionId": "region_5_rudranagar_bazar",
  "displayName": "Region 5 – Rudranagar Bazar",
  "isActive": true,
  "isCentralHub": true,
  "centerLatLng": { "lat": 21.73, "lng": 88.10575 },
  "radiusKm": 10,
  "localities": ["Rudranagar Bazar", "Rudranagar", "Harinbari", "Sagar Rural Hospital area"],
  "boundary": { "type": "Polygon", "coordinates": [[[88.10575, 21.82], ["..."]]] }
}
```

### `Order` (COD Placement Snapshot)
```json
{
  "orderId": "UUID",
  "orderNumber": "BHJ-GS-10042",
  "customerId": "user_cust_...",
  "outletId": "outlet_...",
  "regionId": "region_5_rudranagar_bazar",
  "status": "PENDING_ACCEPTANCE",
  "version": 1,
  "paymentMethod": "COD",
  "currency": "INR",
  "totalPayablePaise": 28500,
  "deliveryOtpHash": "sha256:...",
  "createdAt": "Date"
}
```

---

## 6. Operational Retention, Transactions & Backup Drills

- **Transactions:** Multi-document critical operations (COD Order creation + Payment/Outbox; Delivery OTP verification + `Payment=COLLECTED` + `CashLedger` + Rider `cashOutstandingPaise` + `Order=DELIVERED`) execute inside MongoDB ACID transactions on replica sets.
- **Short GPS Retention:** `delivery_location_events` records expire via TTL policy once delivery closes, minimizing location PII storage.
- **Automated Backups & Drills:** Managed MongoDB continuous oplog snapshots + encrypted daily snapshots in `ap-south-1`, verified via disposable restore drills before production go-live (`CP-17.04`).
