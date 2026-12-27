# BHOJORA — Business Rules (Commissions, Fees, Cancellations & Serviceability)

**Current Scope:** `CP-01.10` (Restaurant Commission Model) & `CP-01.11` (Delivery Fee Model) completed; Sections 3–4 reserved for `CP-01.12`–`CP-01.13`.  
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

*Scheduled for `CP-01.12 — Define cancellation and refund rules`.*

---

## 4. Serviceability Rules (`CP-01.13`)

*Scheduled for `CP-01.13 — Define serviceability rules`.*
