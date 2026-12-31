# BHOJORA — Phase 12 Audit: Admin Web Dashboard (`client/admin-web/`)

**Checkpoint:** `CP-12.01` (Read-only audit)  
**Date:** 2026-12-31  
**Scope:** `client/admin-web/src/` (11 source files) and live backend endpoints consumed by Admin Web.

## 1. Existing Module Inventory

| File | Size | Role | Primary Backend APIs |
| :--- | :--- | :--- | :--- |
| `src/App.tsx` | 39.8 KB | Executive shell, MFA login & RBAC verification | `/api/v1/auth/login`, `/auth/mfa/send`, `/auth/mfa/verify`, `/rbac/me` |
| `src/components/AdminGovernanceDashboard.tsx` | 29.7 KB | Platform overview, users/outlets/partners status, config proposals, audit logs | `/api/v1/admin/overview`, `/admin/config`, `/admin/config/proposals`, `/admin/users`, `/admin/outlets`, `/admin/partners`, `/admin/audit-logs` |
| `src/components/FinanceSettlementPanel.tsx` | 3.9 KB | Pending refunds & settlement batch list (missing COD reconciliation) | `/api/v1/finance/refunds`, `/api/v1/finance/settlement-batches` |
| `src/components/ZoneGovernancePanel.tsx` | 14.5 KB | Legacy Kolkata GeoJSON Polygon CRUD (missing Gangasagar Phase 1 regions) | `/api/v1/zones?includeInactive=true`, `/api/v1/admin/zones` |
| `src/components/DeliveryPartnerReviewQueue.tsx` | 19.1 KB | Rider onboarding & KYC review queue | `/api/v1/delivery/admin/applications`, `.../review` |
| `src/components/OnboardingReviewQueue.tsx` | 18.6 KB | Restaurant onboarding, private docs & statutory FSSAI review | `/api/v1/admin/restaurant-applications`, `/restaurant/documents/:id/access` |
| `src/components/SupportOperationsDashboard.tsx` | 32.9 KB | Tickets, templates, assignment, escalation & resolution | `/api/v1/support/tickets*` |
| `src/components/AiReviewDashboard.tsx` | 16.8 KB | Human-in-the-loop AI proposals queue | `/api/v1/ai/proposals*`, `/api/v1/ai/metrics` |

## 2. Audit Findings (`124` Legacy / Label Hits)

### A. Kolkata / Salt Lake Branding & Sample Defaults
- `App.tsx`: `"Kolkata Grid Active"`, `"All 5 Kolkata Corridors Operating Normal"`, `"Salt Lake Sector V · Park Street · Ballygunge · New Town · Shyambazar"`, `"Salt Lake Central Cloud Kitchen"`.
- `AdminGovernanceDashboard.tsx`: `"Kolkata Operating Parameters"`, `"Monsoon Waterlogging Mode (Kolkata weather protocol)"`, `"pending inspections"` summary copy.
- `DeliveryPartnerReviewQueue.tsx`: sample `city: 'Kolkata'`, `'State Bank of India — Kolkata Main Branch'`, `'HDFC Bank Salt Lake Sector 1'`, `"approve Kolkata zone"`.
- `ZoneGovernancePanel.tsx`: defaults to `'salt-lake'` / `'Salt Lake Sector V & Bidhannagar'` using `KOLKATA_ZONE_IDS`.

### B. Legacy Trust / Platform Inspection Copy
- `OnboardingReviewQueue.tsx`: displays `"Platform Inspection kept strictly separate"` / `platformInspectionStatus` UI labels. **Compliance rule:** retain statutory `fssaiVerificationStatus` and private document inspection; soften/clean obsolete Trust/lab wording without dropping API fields required by backend contracts.
- `SupportOperationsDashboard.tsx`: `"independent trust & safety verification"`, `"certified inspection scores"`, `TRUST_SAFETY_ADMIN` select option (retired role per Phase 05).

### C. Missing Phase 11 & Gangasagar Phase 1 Integrations
1. **COD Reconciliation Dashboard (`FinanceSettlementPanel.tsx`):**
   - Already-built `CP-11.03` backend routes are not wired yet:
     - `GET /api/v1/finance/cod/summary` (MFA-enforced)
     - `POST /api/v1/finance/cod/handovers` (MFA-enforced)
   - Need integer-paise summary cards (`totalCollectedPaise`, `totalHandedOverPaise`, `totalOutstandingPaise`, `totalDiscrepancyPaise`), per-rider COD ledger table, and a validated hub cash handover form.
2. **Gangasagar Phase 1 Regions (`ZoneGovernancePanel.tsx`):**
   - Backend exposes read-only `GET /api/v1/geolocation/regions` and `/api/v1/geolocation/regions.geojson` for:
     - `region_2_krishnanagar` (`21.777352, 88.092519`, `5 km`)
     - `region_5_rudranagar_bazar` (`21.730000, 88.105750`, `10 km`, hub)
     - `region_4_kalibazar` (`21.670843, 88.078756`, `5 km`)
   - No backend `PATCH /geolocation/regions/:regionId` exists yet; display active Gangasagar Phase 1 region cards read-only (keeping `kachuberia` and `chemaguri_dhablat` inactive) alongside existing `/admin/zones` controls.

## 3. Execution Plan (Sub-Checkpoints `CP-12.02`–`CP-12.05`)

- **`CP-12.02`:** Migrate `App.tsx`, `AdminGovernanceDashboard.tsx`, `DeliveryPartnerReviewQueue.tsx`, `OnboardingReviewQueue.tsx`, and `SupportOperationsDashboard.tsx` to Gangasagar Phase 1 copy; remove retired `TRUST_SAFETY_ADMIN` option and Trust-score wording while retaining statutory FSSAI verification and MFA checks.
- **`CP-12.03`:** Wire `FinanceSettlementPanel.tsx` to live `GET /api/v1/finance/cod/summary` and MFA-gated `POST /api/v1/finance/cod/handovers` with integer-paise formatting and zero fake rows.
- **`CP-12.04`:** Upgrade `ZoneGovernancePanel.tsx` to display live Gangasagar Phase 1 regions from `GET /api/v1/geolocation/regions` (highlighting `region_5_rudranagar_bazar` as central hub and inactive future corridors honestly) alongside existing zone CRUD.
- **`CP-12.05`:** Phase 12 Gate — `6/6` workspace `typecheck`, `6/6` workspace builds, standalone `customer-mobile` `tsc`, `52/52` backend test suites, `security:secrets`, and residual legacy UI scan.

## 4. Non-Goals / Safety Constraints
- Do not modify backend RBAC/MFA gates or fake `mfaVerified: true`.
- Do not invent or alter Gangasagar coordinates or activate `kachuberia` / `chemaguri_dhablat`.
- Do not break API compatibility with existing `/api/v1/admin/*` or `/api/v1/zones` routes.
- Preserve `DESIGN.md` tokens and never stage `inst_user_settings.tmp`.
