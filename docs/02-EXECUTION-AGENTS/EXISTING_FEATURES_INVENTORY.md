# BHOJORA — Existing Features Inventory

**Phase:** `PHASE 00` (`CP-00.16`)  
**Scope:** Complete repository feature map categorized by `REUSE`, `REFACTOR`, and `REMOVE` for the Gangasagar marketplace transformation.

---

## 1. Platform, Auth & Governance
- **Auth, Sessions & Brute-Force Protection (`identity`):** Email/phone register, password login (`Scrypt`), HS256 JWT + token rotation, `Bearer` & `HttpOnly` cookie + CSRF transport, 4-failure 1h lockout, `/auth/logins` audit log -> **REUSE + EXTEND** (add live Mobile SMS OTP gateway).
- **RBAC & Privileged MFA (`rbac`):** 12-role permission matrix, tenant membership (`RESTAURANT_OWNER` / `MANAGER` / `KITCHEN_STAFF`), step-up MFA on privileged roles -> **REFACTOR** (remove `INSPECTOR`, `INSPECTION_REVIEWER`, `TRUST_ADMIN` and `inspection:*` / `safety:*` permissions).
- **DPDP Privacy & Consents (`privacy`, `customer`):** Consent logging, data export, scheduled erasure/anonymization -> **REUSE**.
- **Compliance Validation (`compliance`):** FSSAI 14-digit & GSTIN 15-char checks -> **REFACTOR** (retain FSSAI/GSTIN statutory validation; remove `INSPECTOR_ACCREDITATION` & Kolkata pilot checklist items).
- **Admin Governance Console (`governance`, `admin-web`):** Entity suspend/activate, 2-person config proposal/review, audit logs -> **REFACTOR** (remove trust scorecards & `InspectionReviewerQueue`; add COD & Gangasagar region dashboards).

## 2. Customer Features (`client/customer-web` & Core APIs)
- **Location & Zones (`outlet`, `KolkataZonesSection`, `LocationPermissionSheet`, `deliveryGraph.ts`):** GPS coordinate capture, saved addresses, Kolkata bounds & 15 km Dijkstra/A* routing -> **REFACTOR** (replace Kolkata bounds & graph with Gangasagar Regions 2, 4, 5 engine).
- **Discovery & Search (`discovery`, `KitchenDiscovery.tsx`):** Search, cuisines, Veg/Non-Veg, open now, ETA/price sort, `verifiedOnly` filter, `TrustBadge` -> **REFACTOR** (keep marketplace discovery/filters; strip `verifiedOnly`, `TrustBadge`, safety rankings).
- **Restaurant Profile & Menu (`TrustProfileDialog.tsx`, `OutletMenuDialog.tsx`, `catalog`):** Restaurant address, hours, Maps link, kitchen photos, menu categories/items/variants/add-ons, FSSAI display -> **REFACTOR** (remove Trust Score bars & SHA-256 QR card from profile).
- **Cart & Pricing (`cart`, `pricing`, `CartCheckoutDialog.tsx`):** Single-outlet cart, server-authoritative INR paise quote, promo split, HMAC quote tamper check -> **REUSE + REFACTOR** (strip `platformInspectionStatus` checks & add Gangasagar region delivery fees).
- **Checkout & Payments (`payments`):** Sandbox gateway (`UPI`, `CARD`, `NETBANKING`) -> **REFACTOR** (make **COD primary**; gate online payment behind config flag disabled by default).
- **Orders, Complaints & Reviews (`orders`, `support`, `CustomerOrdersDialog.tsx`):** Order lifecycle state machine, append-only ledger, cancellation, reorder, 3-dim reviews, All-Orders Complaints Center -> **REUSE + REFACTOR** (add COD states & remove safety-allegation/Trust hooks).

## 3. Restaurant Partner Features (`client/restaurant-web`, `restaurant`, `catalog`, `outlet`, `orders`)
- Onboarding application wizard, legal/FSSAI/GSTIN/bank submission, admin approval (`RestaurantOnboardingPanel`, `OnboardingReviewQueue`) -> **REFACTOR** (Gangasagar regions & real document storage).
- Outlet hours & special closures (`OutletZonesPanel`) -> **REFACTOR** (Gangasagar regions).
- Menu categories, items, customizations, stock availability, URL photo field (`MenuCatalogPanel`) -> **REUSE + EXTEND** (add dish photo upload & earnings/settlement views).
- Live Kitchen Order Dashboard (`KitchenOrderDashboardPanel`) -> **REUSE**.

## 4. Delivery Partner Features (`client/delivery-mobile`, `delivery`)
- Mobile onboarding wizard (DL/RC/PAN, vehicle, bank, emergency contact) & admin approval (`DeliveryPartnerReviewQueue`) -> **REFACTOR** (Gangasagar regions, modular UI components, consistent light Bhojora theme).
- Shift availability, auto-dispatch offer timer, pickup/drop OTP, GPS tracking events, SOS/incidents -> **REUSE + EXTEND** (fix missing `orderStore` wiring; add COD cash collection, cash balance & handover workflow).
- Earnings & payouts (`finance_partner_earnings`, stub UI tab) -> **REFACTOR / BUILD** (`CashLedger` & `CashSettlement`).

## 5. Legacy Trust, Inspection & Pilot Features (Targeted Removal — Phase 02)
- `client/inspector-mobile`, `server/src/modules/inspector`, `inspection`, `safety`, `pilot`, `expansion`.
- `PilotInfoDialog.tsx`, `PillarsSection.tsx`, `qrCode.ts`, `InspectionReviewerQueue.tsx`, `CLEAN_DINE_CLUB` loyalty tier, `/analytics/trust`, `INSPECTION_COMPLETED` / `OUTLET_SUSPENDED` notifications, Kolkata sample fixtures (`kitchens.ts`).
