# BHOJORA Gangasagar — Four-Module Specification & Feature Catalogue

**Checkpoint:** `CP-01.02` (Define all four application modules)  
**Shared Foundation:** All four modules connect to one shared Express `/api/v1` backend, MongoDB database, identity/RBAC core, order engine, COD cash ledger, and dispatch system. Every frontend route and backend API enforces role-scoped and resource-level authorization independently; URL manipulation must never expose another role's data.

---

## 1. The Four Application Modules

### Module A — Customer Application (`client/customer-web` + Android Capacitor)
- **Target Routes:** `/`, `/restaurants`, `/restaurant/:slug`, `/cart`, `/checkout`, `/orders`, `/orders/:orderId`, `/profile`, `/addresses`
- **Auth & Profile:** Mobile OTP registration, login/logout, customer profile, notification preferences.
- **Location & Discovery:** Current GPS location detection, manual address entry, map-based address selection, saved addresses management, Gangasagar serviceability check & delivery region detection (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar`), restaurant discovery, restaurant search, cuisine categories, food search, veg/open-now/ETA/price filters.
- **Restaurant & Menu:** Restaurant profile details (address, IST operating hours, cuisine, rating, FSSAI licence display, kitchen/food photos), menu categories, dish details, customizations, add to cart.
- **Cart, Checkout & COD:** Single-outlet cart management, server-authoritative INR paise price calculation, Cash on Delivery (`COD`) default checkout, optional online payment architecture (disabled by default), order confirmation.
- **Post-Order:** Order history, live order status, rider tracking when enabled, Delivery OTP view, customer reviews, reordering, order cancellation, refund status info, All-Orders Complaints Center & customer support, notifications.

### Module B — Restaurant Application (`client/restaurant-web`)
- **Target Routes:** `/restaurant-panel/dashboard`, `/restaurant-panel/orders`, `/restaurant-panel/menu`, `/restaurant-panel/availability`, `/restaurant-panel/earnings`, `/restaurant-panel/profile`
- **Onboarding & Compliance:** Restaurant registration, owner authentication, business info & profile, restaurant geolocation (`EPSG:4326`), Gangasagar region association, FSSAI licence & required seller compliance document upload, Admin approval status.
- **Availability & Menu:** Restaurant online/offline availability toggle, operating hours, menu category management, food item CRUD, food photo upload, INR paise pricing, food customizations, stock/out-of-stock toggles.
- **Order Operations & Finance:** Incoming order alerts, accept order, reject order with reason, preparation time selection, `Preparing` status, `Ready for Pickup` status, assigned rider info, order history, sales dashboard, commission breakdown, settlement records, restaurant support.

### Module C — Delivery Partner Application (`client/delivery-mobile`)
- **Target Routes:** `/delivery/dashboard`, `/delivery/assignments`, `/delivery/current-order`, `/delivery/history`, `/delivery/earnings`, `/delivery/profile`
- **Onboarding & Availability:** Rider registration, OTP authentication, rider profile, identity & applicable vehicle documentation submission, Admin approval gate, preferred Gangasagar region selection, online/offline availability toggle.
- **Delivery Execution & COD:** Live delivery assignments inbox, assignment accept/decline, navigation to restaurant, pickup confirmation, customer navigation & delivery instructions, 4-digit Delivery OTP verification, COD cash collection confirmation.
- **Cash Ledger & Support:** Completed deliveries history, earnings dashboard, cash collected vs cash outstanding balance, cash handover & settlement history, support & incident/SOS reporting.

### Module D — Administrator Dashboard (`client/admin-web`)
- **Target Routes:** `/admin/dashboard`, `/admin/customers`, `/admin/restaurants`, `/admin/riders`, `/admin/orders`, `/admin/regions`, `/admin/finance`, `/admin/settlements`, `/admin/reports`, `/admin/settings`
- **Marketplace Governance:** Business overview KPIs, customer management, restaurant management & onboarding/FSSAI approval, rider management & KYC approval, live order monitoring & intervention, manual delivery assignment & reassignment.
- **Regions & Maps:** Gangasagar region management (activate/deactivate Regions `2`, `4`, `5`; edit center, radius, locality references; map-based operational monitoring; keep `Kachuberia` and `Chemaguri–Dhablat` inactive until approved; add future regions).
- **Finance, COD & Operations:** Restaurant commission rules, delivery charge rules, platform fee settings, payment method toggle (`COD` primary / online payment toggle), COD reconciliation, restaurant settlements, rider cash settlements, promotional discounts, customer support & complaints/disputes, financial/order/zone analytics, notifications management, immutable admin audit logs, platform configuration.

---

## 2. Core Feature Catalogue (Marketplace Domains)

### F01 — Identity, Profiles & Access
- Mobile OTP registration & login, email/password recovery, rotating JWT + session revocation.
- Customer, restaurant staff, delivery partner, and admin profiles; consent and DPDP deletion records.
- Strict RBAC across 9 marketplace roles (`CUSTOMER`, `RESTAURANT_OWNER`, `RESTAURANT_MANAGER`, `KITCHEN_STAFF`, `DELIVERY_PARTNER`, `SUPPORT_AGENT`, `OPS_ADMIN`, `FINANCE_ADMIN`, `SUPER_ADMIN`), mandatory admin MFA, OTP rate limiting & brute-force lockouts.

### F02 — Gangasagar Geolocation, Regions & Discovery
- GPS permission only when needed; manual address and map-pin entry (`EPSG:4326`).
- Gangasagar Phase 1 serviceability (`2dsphere` polygons, radius check, Haversine nearest-center overlap priority `Region 2 -> Region 4 -> Region 5`).
- Restaurant, cuisine, and food search; filters for dietary labels, open status, ETA, price, and distance; map/list views; recent searches.
- Out-of-service-area feedback without inventing coordinates or enabling inactive regions (`Kachuberia`, `Chemaguri–Dhablat`).

### F03 — Restaurant, Outlet, FSSAI & Menu Management
- Partner application, seller legal details, FSSAI licence/registration and document review workflow.
- Outlet hours, availability toggle, Gangasagar region association.
- Menu categories, items, food photography, variants/add-ons, integer paise prices, tax configuration, dietary tags, allergen declarations, stock toggles.
- Public restaurant profile displaying cuisines, street address, hours, diner ratings, menu, and FSSAI registration info (no Trust Score or laboratory-testing fields).

### F04 — Cart, Server Pricing & Order Workflow
- Single-outlet cart validation, server-side tamper-proof quote calculation in integer INR paise, quote expiry.
- Order lifecycle state machine (`Pending Acceptance -> Accepted -> Preparing -> Ready for Pickup -> Picked Up -> Completed`, plus `Rejected` / `Cancelled`).
- Snapshotted address, items, taxes, cancellation reason rules, and historical reorder.

### F05 — COD Financial Engine, Online Payments & Settlements
- **COD Primary Lifecycle (`PENDING` -> `COLLECTED` -> `PARTIALLY_REFUNDED` / `REFUNDED` / `FAILED` / `DISPUTED`):** Cash collection permitted strictly after valid Delivery OTP verification.
- Rider cash ledger (`CashLedger`), rider outstanding balance, cash handover, Admin COD reconciliation, restaurant commissions, delivery payouts, settlement batches (`CashSettlement`), refund ledgers, idempotency protection.
- Secondary online payment architecture guarded by configuration (`disabled by default`) with signed webhook validation when enabled.

### F06 — Rider Dispatch & Delivery Execution
- Preferred region & online/offline shift rules; automated nearest/available rider assignment plus manual Admin assignment.
- Offer timeout & reassignment, pickup confirmation, Delivery OTP validation (`4 digits`, attempt lockout), live tracking when enabled, incident/SOS reporting, cash ledger summary.

### F07 — Reviews, All-Orders Complaints, Support & Disputes
- Verified-order customer ratings & reviews with restaurant responses and moderation.
- All-Orders Complaints Center inside the Customer Orders view enabling complaint filing/tracking across every order status, Admin support ticket queues/SLAs, refund disputes, and immutable case history.

### F08 — Notifications, Governance, Reporting & Platform Config
- Bilingual (`en-IN` / `bn-IN`) order, rider, and admin notifications (in-app, SMS, email, WhatsApp adapters when configured) with consent/opt-out rules.
- Region analytics, order & financial reports, discount/coupon controls, immutable admin audit logs, backups, and security monitoring.

---

## 3. Cross-Cutting Acceptance Requirements

For every module and API feature verify: authorized roles, strict resource-ownership isolation, Zod input validation, server-side paise financial math, idempotency on mutations, responsive states (`loading`, `empty`, `error`, `offline`, `success`), audit trail logging, and automated unit + integration + regression coverage.
