# BHOJORA — Business Rules (Commissions, Fees, Cancellations & Serviceability)

**Current Scope:** `CP-01.10`–`CP-01.13` completed (Restaurant Commission Model, Delivery Fee Model, Cancellation & Refund Rules, and Gangasagar Serviceability Rules).  
**Platform:** Bhojora — Gangasagar Hyperlocal Food Ordering & Delivery Platform  
**Related Specs:** [PRD.md](./PRD.md) · [COD_AND_FINANCE.md](./COD_AND_FINANCE.md) · [ORDER_WORKFLOW.md](./ORDER_WORKFLOW.md)

---

## 1. Restaurant Commission Model (`CP-01.10`)

### 1.1 Business Principles
- **Commercial Marketplace Alignment:** Bhojora earns a configurable percentage commission per completed order (`DELIVERED` + payment `COLLECTED` / `CAPTURED`), replacing all retired Food Trust Score / laboratory-tier discounts (`CP-02` deprecation scope).
- **Server-Authoritative Calculation:** Commission rates, tax deductions, and net restaurant payouts are computed exclusively on the backend in integer paise (`INR * 100`) using `FinanceService.assertPaiseCurrency` and `FinanceService.calculateCommissionPaise` / basis-point math. Clients never transmit or override commission amounts.
- **No Uncollected Fee Liability:** Orders that are `REJECTED` by the restaurant or cancelled prior to food preparation (`CP-01.08` / `CP-01.12`) incur **₹0** commission.

### 1.2 Commissionable Base Definition

Using fields computed by `computeServerPricingBreakdown` (`pricing.math.ts`):

```text
commissionableBasePaise =
    itemsSubtotalPaise
  + packagingChargePaise
  - restaurantFundedDiscountPaise
```

**Explicit Exclusions from Commissionable Base:**
- `deliveryFeePaise` (delivery logistics fee belongs to platform/rider compensation, defined in `CP-01.11`)
- `platformFeePaise` (platform technology/service fee)
- `tipPaise` (100% pass-through to the assigned Delivery Partner)
- Customer-paid GST on food (`lineTaxPaise`), which is collected/accounted separately under statutory GST rules

### 1.3 Rate Resolution Hierarchy & Governance

1. **Per-Outlet Commercial Rate (`outletCommissionBps` / `ratePercent`):** Stored on the approved Restaurant commercial profile (onboarding contract / admin configuration). Overrides platform/region defaults when set.
2. **Region Override Rate (Optional):** Configurable per active Phase 1 Gangasagar region (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar`).
3. **Platform Default Rate:** Global baseline configured in platform finance settings (`defaultCommissionBps`, e.g., configurable 15%–20% commercial baseline determined by Operations/Finance prior to production launch; stored dynamically, never hardcoded into client bundles).

**Governance & Change Control:**
- Commission rate changes require `FINANCE_ADMIN` or `SUPER_ADMIN` role with satisfied step-up MFA (`CP-01.03`), mandatory reason (`>= 8` characters), and an immutable `AdminAuditLog` entry.
- Active in-flight orders **freeze** the snapshot of `commissionRateBps` and breakdown values at order creation (`Step 13` of `ORDER_WORKFLOW.md`); later admin rate edits never retroactively alter already-placed orders.

### 1.4 Statutory Taxes & Coupon Splits

- **Coupon / Promo Funding (`CouponFundingSplitDto`):** Promo discounts split deterministically via `platformShareBps + restaurantShareBps = 10000` (100%). Only `restaurantFundedPaise` reduces the restaurant's net payout.
- **GST on Platform Commission:** Platform charges statutory GST (standard Indian 18% service rate on `commissionPaise`, configurable via tax config) and records a `TAX` entry alongside `COMMISSION` in `LEDGER_ENTRY_TYPES`.
- **Statutory TCS/TDS Compliance:** Where applicable under Indian GST/Income Tax rules for e-commerce operators, withholding entries are computed deterministically per completed order and surfaced in restaurant settlement statements (`Module B` Earnings & Settlements).

### 1.5 Per-Order Restaurant Net Payout Formula

```text
netRestaurantPayablePaise =
    itemsSubtotalPaise
  + packagingChargePaise
  - restaurantFundedDiscountPaise
  - commissionPaise
  - commissionGstPaise
  - statutoryWithholdingPaise
  + customerFoodTaxPassThroughPaise   (when collected & remitted by restaurant per GST slab)
```

*(Note: When Bhojora remits food GST directly under applicable Section 9(5) e-commerce operator rules, `customerFoodTaxPassThroughPaise` is `0` and Bhojora records food tax remittance separately under `TAX` ledger entries; exact GST liability flag is tracked per restaurant GST registration status at onboarding.)*

### 1.6 Ledger Posting & Settlement Lifecycle

1. **Pending State (`PENDING`):** While an order is in `PENDING_ACCEPTANCE` .. `OUT_FOR_DELIVERY`, expected commission appears only as *Estimated / Pending* in `Module B` and is **not** payable or owed.
2. **Ledger Recognition (`DELIVERED` + `COLLECTED`):** Upon OTP-verified delivery and COD collection confirmation (`COD_AND_FINANCE.md` Section 3):
   - Append `COMMISSION` ledger record (`LEDGER_ENTRY_TYPES`) tied to `outletId` and `orderId`.
   - Record restaurant credit/net payable balance for the settlement period.
3. **Batch Settlement (`SettlementBatchRecord`):** Periodic payouts (`createSettlementBatchSchema` in `finance.types.ts`) group net restaurant balances over `[periodStartIso, periodEndIso]`, deduct any approved dispute/fault chargebacks (`CP-01.12`), and generate an immutable `PAYOUT` ledger record (`PENDING` -> `DISPATCHED` -> `SETTLED` -> `RECONCILED`).
4. **Module Visibility & Isolation:**
   - **Restaurant (`Module B`):** Sees order-level gross total, commission deduction, GST on commission, coupon split, and net payable for its own `outletId` only.
   - **Admin (`Module D`):** Configures rates, previews commission margin reports by region/outlet, and executes/reconciles settlement batches with full `AdminAuditLog` trace.

---

## 2. Delivery Fee & Rider Pay Model (`CP-01.11`)

### 2.1 Customer Delivery Fee Components

Customer delivery fees and platform charges are computed exclusively on the backend in integer paise (`computeServerPricingBreakdown` in `pricing.math.ts`, locked for `QUOTE_TTL_SECONDS = 600` via `HMAC-SHA256` signature):

```text
deliveryFeePaise =
    deliveryBaseFeePaise
  + distanceFeePaise
  + operationalSurgePaise
  - deliveryWaiverPaise
```

Where:
- **Base Slab (`deliveryBaseFeePaise`):** Configurable minimum delivery fee per active Phase 1 Gangasagar region (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar`), covering the configurable base distance band (e.g., first 2.0 km).
- **Distance Charge (`distanceFeePaise`):** Computed from `distanceMeters` between restaurant and customer address (road-routing distance when provider is active; Haversine straight-line distance multiplied by regional route factor otherwise) at the region's configurable `perKmPaise` rate (existing codebase baseline: `DELIVERY_PER_KM_PAISE = 600` paise/km beyond base distance, or configurable per-km slab).
- **Operational / Weather Surcharge (`operationalSurgePaise`):** Disabled by default (`0`). Activated only when `monsoonWaterloggingMode` or regional peak-event configuration (`PlatformConfigRecord`) is explicitly enabled under governance controls.
- **Delivery Fee Waiver (`deliveryWaiverPaise`):** Optional admin-configured free-delivery cart threshold or promo subsidy, clamped to `[0, deliveryBaseFeePaise + distanceFeePaise + operationalSurgePaise]`.

### 2.2 Platform Fee, Packaging & Rider Tip Rules

- **Platform Fee (`PLATFORM_FEE_PAISE`):** Separate fixed per-order service charge (`500` paise default in `pricing.types.ts`, configurable via governance proposal in `governance.types.ts`), excluded from both restaurant commission base and rider earnings.
- **Packaging Fee:** Bounded per-unit (`PACKAGING_PER_UNIT_PAISE = 1000`, capped at `PACKAGING_MAX_PAISE = 4000` or merchant menu packaging override) and credited to the restaurant per Section 1.
- **Rider Tip (`tipPaise`):** Voluntary customer add-on (`0 <= tipPaise <= MAX_TIP_PAISE`, where `MAX_TIP_PAISE = 50000`), passed **100% net** to the assigned Delivery Partner.

### 2.3 Delivery Partner Earnings Model (`PartnerEarningsRecord`)

Customer-facing free-delivery promotions or fee waivers **never** reduce a rider's contractual pay. Rider compensation per completed delivery (`createPartnerEarningsSchema` in `finance.types.ts`) is computed independently:

```text
riderGrossEarningsPaise =
    riderBasePayPaise
  + riderDistancePayPaise
  + incentivePaise
  + tipPaise

riderNetEarningsPaise = riderGrossEarningsPaise - taxPaise
```

- **Posting Trigger:** Recorded under `DELIVERY_EARNINGS` in `LEDGER_ENTRY_TYPES` only upon OTP-verified `DELIVERED` status (`ORDER_WORKFLOW.md` Steps 21–24); rejected or pre-pickup cancelled orders never credit `DELIVERY_EARNINGS` (dry-run / already-arrived compensation is tracked via explicit admin adjustment rules in `CP-01.12`).
- **COD Settlement Separation:** Rider earnings (`riderNetEarningsPaise` owed *to* rider) are tracked distinctly from `cashOutstandingPaise` (COD cash owed *by* rider), reconciled in `CashSettlement` batches rather than undocumented informal deductions.

### 2.4 Governance, Integrity & Phase 02 Cleanup Note

- Fee/slab edits (`deliveryBaseFeePaise`, `perKmPaise`, `platformFeePaise`, surge toggles) require `FINANCE_ADMIN` / `OPS_ADMIN` / `SUPER_ADMIN` with MFA verification and `AdminAuditLog` trace.
- Phase 02 (`CP-02`) removes retired Trust/Safety snapshot fields (`outletInspectionStatus`, `outletSafetyScore`) from `PricingQuoteRecord` while preserving integer-paise HMAC quote integrity, and Phase 04 replaces `KolkataZoneId` (`delivery.ts`) with Gangasagar `regionId` associations.

---

## 3. Cancellation & Refund Rules (`CP-01.12`)

### 3.1 Actor-Scoped Cancellation Matrix

Cancellation authority is strictly enforced server-side against `Order.status` (`ORDER_STATUSES` / planned Phase 09 granularity) and actor role (`USER_ROLES_AND_PERMISSIONS.md`):

| Order Stage | Customer (`Module A`) | Restaurant (`Module B`) | Rider (`Module C`) | Admin (`Module D`) | Financial & COD Outcome |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Pending acceptance / `CONFIRMED` (Pre-Prep)** (`CUSTOMER_CANCELLABLE_STATUSES_SET`) | Allowed (free, self-cancel) | Allowed (reject with reason) | N/A | Allowed | `Payment`: `PENDING` -> `FAILED`; `refundStatus: NOT_REQUIRED`; ₹0 commission; ₹0 rider pay |
| **`PREPARING`** | Locked (contact Support) | Allowed via `OUTLET_CANCELLABLE_STATUSES_SET` (fault on outlet) | N/A | Allowed | Restaurant cancellation incurs no customer fee; repeat outlet faults flagged for Ops review |
| **`READY_FOR_PICKUP`** | Locked (contact Support) | Locked (contact Support) | Cannot cancel (decline offer only) | Allowed (`OPS_INTERVENTION`) | Food already prepared; fault attribution decides outlet/customer/platform cost recovery |
| **`OUT_FOR_DELIVERY`** | Locked | Locked | Log delivery failure only (cannot self-cancel) | Allowed (`OPS_INTERVENTION`) | Handled per Section 3.3 delivery failure / refused-COD workflow |
| **`DELIVERED` / `CANCELLED`** | Terminal (no cancel; open support/refund claim if delivered) | Terminal | Terminal | Audit / post-delivery refund only | Post-delivery claims route to Section 3.2 `RefundRecord` flow |

### 3.2 Pre-Collection COD vs. Post-Delivery COD Refunds

- **Pre-Collection Cancellation (`Payment.status === 'PENDING'`):** Because no cash changed hands on COD orders cancelled prior to delivery, no monetary payout occurs: `Order.refundStatus` stays `NOT_REQUIRED`, `Payment.status` transitions to `FAILED`, and no `CashLedger` collection debit exists.
- **Post-Delivery COD Refund (`Payment.status === 'COLLECTED'`):** For delivered COD orders with verified missing items, wrong items, severe quality/spoilage claims, or overcharge disputes:
  1. Customer or Support submits `RefundRecord` via `FinanceService.createRefundRequest` (`amountPaise <= order.totalPayablePaise`), deduplicated with `idempotencyKey`.
  2. Status follows `REFUND_STATUSES` (`REQUESTED` -> `UNDER_REVIEW` -> `APPROVED` | `REJECTED` -> `PROCESSING` -> `COMPLETED` | `FAILED`).
  3. Approval requires privileged Finance/Support/Ops role (`FINANCE_ADMIN` / `OPS_ADMIN` / `SUPER_ADMIN` with satisfied MFA) and writes an immutable `AdminAuditLog` entry.
  4. Backend transitions `Payment.status` -> `PARTIALLY_REFUNDED` or `REFUNDED`, appends a `REFUND` entry in `LEDGER_ENTRY_TYPES`, and adjusts restaurant/platform attribution where outlet fault applies.
- **Optional Online Payments (When Enabled):** Prepaid orders cancelled prior to delivery use `QUEUED_FULL_REFUND` -> `REFUNDED` (`ORDER_REFUND_STATUSES`) via gateway refund APIs, idempotent by `orderId + paymentId`.

### 3.3 Delivery Failure, Customer Refusal & Abuse Controls

- **Restaurant Fault (`OUTLET_OUT_OF_STOCK`, `ACCEPTANCE_TIMEOUT`):** Full customer protection (`NOT_REQUIRED` for COD / full refund if online); `COMMISSION` = ₹0; repeated SLA breaches trigger temporary outlet availability pause.
- **Customer Refused COD / Unreachable at Doorstep (`OUT_FOR_DELIVERY` failure):** Rider logs structured failure (`CUSTOMER_UNREACHABLE`, `CUSTOMER_REFUSED_COD`) via `Module C`, returns sealed food or awaits Ops disposal directive, and receives base/distance dry-run adjustment approved under Ops/Finance rules without recording false `COLLECTED` cash. Repeat customer refusal flags account for temporary COD restriction (`Module D` risk review).
- **Duplicate Refund Prevention:** Every refund creation enforces `idempotencyKey` (`createRefundRequestSchema`) and bounds cumulative approved refunds to `order.totalPayablePaise`.

### 3.4 Phase 09 / 11 Contract Alignment

- Existing `ORDER_CANCEL_REASONS` (`CUSTOMER_CHANGED_MIND`, `ORDERED_BY_MISTAKE`, `DELIVERY_DELAY`, `OUTLET_OUT_OF_STOCK`, `PAYMENT_FAILED`, `OPS_INTERVENTION`) in [orders.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/client/shared/contracts/orders.ts) will be extended in Phase 09 with `RESTAURANT_REJECTED`, `KITCHEN_OVERLOADED`, `ACCEPTANCE_TIMEOUT`, `CUSTOMER_UNREACHABLE`, and `CUSTOMER_REFUSED_COD`.
- Existing `ORDER_REFUND_STATUSES` will add `PARTIALLY_REFUNDED` to match `COD_AND_FINANCE.md` (`PART 5.4`).

---

## 4. Serviceability Rules (`CP-01.13`)

### 4.1 Phase 1 Active Gangasagar Delivery Regions (Part 4.2)

| Region ID | Display Name | Centre Coordinates (`EPSG:4326` Lat, Lng) | Radius | Covered Localities | Operational Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `region_2_krishnanagar` | Region 2 – Krishnanagar | `21.777352, 88.092519` | `5 km` | Mandirtala, Phuldubi, Krishnanagar | **Active (Phase 1)** |
| `region_5_rudranagar_bazar` | Region 5 – Rudranagar Bazar *(Central Hub)* | `21.730000, 88.105750` | `10 km` | Rudranagar Bazar, Rudranagar, Harinbari, Sagar Rural Hospital area | **Active (Phase 1)** |
| `region_4_kalibazar` | Region 4 – Kalibazar | `21.670843, 88.078756` | `5 km` | Light House More Bus Stand, Gangasagar, Kapil Muni Temple area, K1 Bus Stand area | **Active (Phase 1)** |
| *(Future)* `kachuberia` | Kachuberia | Pending Admin JSON config | — | Pending configuration | **Inactive** |
| *(Future)* `chemaguri_dhablat` | Chemaguri–Dhablat | Pending Admin JSON config | — | Pending configuration | **Inactive** |

- **Coordinate Preservation Rule:** Coordinates above are canonical and must never be invented or silently altered. The owner's alternate Kalibazar reference coordinates supplied in the Gangasagar JSON are preserved strictly as metadata reference, never as an automatic primary centre override.
- **Controlled Rollout:** Future regions (`Kachuberia`, `Chemaguri–Dhablat`) stay inactive until separately configured, validated, and activated by MFA-verified Admin approval.

### 4.2 Geospatial Validation & Overlap Resolution (Part 4.3)

1. **Coordinate Reference & Ordering:** Use `EPSG:4326`; store `(lat, lng)` for human-readable centre metadata and GeoJSON `[lng, lat]` order (`isValidGeoJsonPointCoordinates`, `isValidGeoJsonPolygonCoordinates`) for MongoDB `2dsphere` geospatial indexes.
2. **Dual Polygon + Radius Verification:** Do **not** rely solely on axis-aligned bounding boxes. Candidate customer/restaurant coordinates must satisfy both:
   - Polygon containment against the region's imported GeoJSON boundary (`$geoIntersects` / point-in-polygon), noting explicitly that supplied 8-point octagonal polygons approximate circles (so edge points near chord midpoints must be tested explicitly in Phase 04 against radius tolerance).
   - True **Haversine distance** `<= radiusKm` from the region's active centre.
3. **Deterministic Overlap Resolution:** Where a customer coordinate is valid inside multiple active Phase 1 regions (for example, overlaps between `region_5_rudranagar_bazar` 10 km hub and neighboring 5 km zones):
   - Select the active region with the **smallest Haversine distance** to its valid centre.
   - **Exact Tie-Break Priority:** `1. region_2_krishnanagar` -> `2. region_4_kalibazar` -> `3. region_5_rudranagar_bazar`.

### 4.3 Multi-Actor Order Serviceability Gates

A checkout request succeeds **only** if all four checks pass server-side:
1. **Customer Location Gate:** Delivery coordinates resolve to an **Active** Gangasagar region; out-of-range coordinates (or points falling in inactive Kachuberia / Chemaguri–Dhablat) return `OUT_OF_SERVICE_AREA` with nearest active hub info and block cart checkout.
2. **Restaurant Eligibility Gate:** Outlet status is `APPROVED`, operational toggle is online (`OutletOperationalStatus`), current Gangasagar IST time (`Asia/Kolkata`) falls within active `OperatingSlotRecord` windows, and the outlet belongs to a serviceable region/distance radius relative to the customer address.
3. **Rider Availability Awareness:** If zero approved riders exist/are active in the region, Admin receives operational alerts (`Module D`); discovery may warn of extended wait times or temporarily throttle high-distance orders under Ops configuration.
4. **Checkout Re-Validation:** Serviceability is re-verified at checkout (`ORDER_WORKFLOW.md` Step 10 & Step 13) so stale browser tabs cannot place unserviceable orders.

### 4.4 Codebase Migration Scope (Phases 02 & 04)

- Currently [outlet.geo.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/server/src/modules/outlet/outlet.geo.ts) restricts coordinates via `KOLKATA_SERVICE_BOUNDS` (`lat: 22.3–22.85`, `lng: 88.1–88.7`) and seeds Kolkata corridors (`getDefaultKolkataZonesSeed`), which excludes Gangasagar (`~21.67–21.78° N`). Phase 02 & Phase 04 replace these bounds and zone seeds with the imported Gangasagar JSON `DeliveryRegion` records.
