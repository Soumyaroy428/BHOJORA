# BHOJORA — End-to-End User Journey Specifications (Gangasagar Marketplace)

This document defines the complete end-to-end user journeys for the four active Gangasagar marketplace personas across the connected BHOJORA ecosystem (`Customer`, `Restaurant`, `Delivery Partner`, and `Administrator`). *(Phase 02 Deprecation Notice: Earlier Kolkata zones such as Salt Lake and Park Street, Trust Cards, and Independent Inspector workflows are retired from Gangasagar launch scope per `PRD.md`.)*

---

## Table of Active Personas & Modules

| Persona | Primary Module | Secondary Access | Core Focus |
| :--- | :--- | :--- | :--- |
| **1. Customer** | `client/customer-web` (`Module A`) | Android Capacitor App | Location & region check, discovery, menu, COD ordering, Delivery OTP & support |
| **2. Restaurant Partner** | `client/restaurant-web` (`Module B`) | Responsive Web | Onboarding/FSSAI, catalog/availability, order prep lifecycle, commissions & settlements |
| **3. Delivery Partner** | `client/delivery-mobile` (`Module C`) | SMS / OTP fallback | Assignments, navigation, pickup, Delivery OTP, COD cash collection & handovers |
| **4. Support, Finance & Ops Admin** | `client/admin-web` (`Module D`) | — | Region control, partner approvals, dispatch, COD reconciliation, settlements & disputes |

---

## 1. Customer Journeys (Module A — Gangasagar Consumer)

### Journey C1: Mobile OTP Auth, Location Selection & Gangasagar Serviceability
```mermaid
flowchart TD
    A["Open Bhojora (Web / Android)"] --> B{"Session Active?"}
    B -- Yes --> C["Restore Saved Gangasagar Address & Cart"]
    B -- No --> D["Guest Browsing or Mobile OTP Sign-In / Registration"]
    D --> E{"Location Method"}
    E -- GPS --> F["Detect Device Coordinates (EPSG:4326)"]
    E -- Manual --> G["Enter Locality / Manual Address"]
    E -- Map Pin --> H["Select Pin on Interactive Map"]
    F --> I["POST /api/v1/serviceability/check"]
    G --> I
    H --> I
    I --> J{"Inside Region 2, 4, or 5?"}
    J -- Yes --> K["Match Nearest Valid Center (Tie-break: Region 2 -> 4 -> 5)"]
    J -- No --> L["Display Out-of-Service-Area Banner (Kachuberia / Chemaguri-Dhablat Inactive)"]
    K --> M["Load Active Region Home (English / বাংলা)"]
```

- **Pre-conditions:** Customer opens `client/customer-web` or Android Capacitor app.
- **Trigger:** First visit, new address selection, or Mobile OTP sign-in.
- **Gangasagar Region & Language Rules:**
  - Supported active regions: **Region 2 — Krishnanagar** (`5 km`: Mandirtala, Phuldubi, Krishnanagar), **Region 5 — Rudranagar Bazar** (`10 km` central hub: Rudranagar Bazar, Rudranagar, Harinbari, Sagar Rural Hospital area), and **Region 4 — Kalibazar** (`5 km`: Light House More Bus Stand, Gangasagar, Kapil Muni Temple area, K1 Bus Stand area).
  - Overlap resolution selects nearest center using Haversine distance (`Region 2 -> Region 4 -> Region 5` tie-breaker); `Kachuberia` and `Chemaguri–Dhablat` remain inactive until approved.
  - Supports bilingual UI labels (`English` / `বাংলা`).
- **Edge Cases:**
  - *Location permission denied:* Prompts clean fallback to manual address entry or map-pin picker without blocking guest browsing.
  - *Outside active Gangasagar radius/polygon:* Clearly explains non-serviceability while preventing checkout for unserviceable coordinates.
  - *Network loss:* Non-blocking offline banner displaying cached last-loaded restaurant list.

---

### Journey C2: Restaurant Search, Restaurant Details & Menu Customization
```mermaid
flowchart TD
    A["Active Region Home / /restaurants"] --> B["Search Restaurant or Dish + Filter (Cuisine, Veg/Non-Veg, Open Now, ETA, Price)"]
    B --> C["Select Restaurant -> /restaurant/:slug"]
    C --> D["View Address, Hours, Cuisine, Diner Rating, FSSAI Info & Photos"]
    D --> E["Browse Menu Categories & Food Items"]
    E --> F["Select Portion / Add-ons & Tap Add to Cart"]
    F --> G{"Cart Already Has Different Outlet?"}
    G -- Yes --> H["Prompt Single-Outlet Replace Confirmation"]
    G -- No --> I["Update Cart & Server Validation"]
```

- **Happy Path:**
  1. Customer searches dishes or restaurants, or filters by cuisine category, dietary flag (`Pure Veg` / `Non-Veg` / `Egg`), `Open Now`, price, or delivery time.
  2. Opening `/restaurant/:slug` displays restaurant metadata (cuisines, Gangasagar street address, operating hours, ratings, menu, photos, and statutory FSSAI registration details). *(No Trust Score, Trust Card, or hygiene-lab filter is displayed.)*
  3. Customer customizes items (variants/add-ons) into a single-outlet cart.
- **Edge Cases:**
  - *Closed outlet / out-of-stock item:* Add-to-cart controls are disabled (`Disabled / Inactive`) with clear next-open or unavailable indicators.
  - *Multi-outlet add:* Prompts confirmation before replacing active cart items.

---

### Journey C3: Cart, Authoritative Server Pricing & COD Checkout
- **Trigger:** Customer opens `/cart` -> proceeds to `/checkout`.
- **Key Flow:**
  1. Backend (`POST /api/v1/checkout/quote`) computes authoritative integer **paise** totals from catalog DB prices, packaging, Gangasagar delivery distance charge, configurable platform fee, GST, and valid discounts — never trusting client prices.
  2. Customer selects or creates a saved Gangasagar delivery address (`/addresses`) validated inside an active region.
  3. **Primary Payment Method — Cash on Delivery (`COD`):** Selected by default. *(Optional online payment architecture remains hidden/disabled by default unless enabled in platform config.)*
  4. Customer reviews total payable and confirms order (`POST /api/v1/orders` with idempotency key + `quoteId`).
- **Edge Cases:**
  - *Item price or stock changed since cart add:* Server rejects stale quote (`ITEM_PRICE_CHANGED`), forcing transparent UI price/stock refresh before checkout.
  - *Duplicate tap on Confirm Order:* Server idempotency key prevents duplicate order creation.

---

### Journey C4: Order Lifecycle, Rider Tracking & Delivery OTP Completion
```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant App as Customer App
    participant API as Shared Backend API
    participant Rest as Restaurant Panel
    participant DP as Delivery App

    Customer->>App: Confirm COD Order
    App->>API: POST /api/v1/orders (paymentMethod: COD, quoteId)
    API-->>App: Order Confirmed (State: CONFIRMED, Payment: PENDING COD, Delivery OTP Issued)
    API->>Rest: New Order Notification
    Rest->>API: Accept Order + Set Prep Time -> PREPARING -> READY_FOR_PICKUP
    API->>DP: Assign Eligible Region Rider
    DP->>Rest: Arrive & Confirm Pickup -> OUT_FOR_DELIVERY
    API-->>App: Live Order Status (+ Rider Tracking when enabled)
    DP->>Customer: Deliver Order & Request 4-Digit Delivery OTP
    Customer->>DP: Share 4-digit Delivery OTP & Pay Cash (COD)
    DP->>API: POST /api/v1/delivery/assignments/:id/complete (OTP + COD Collected)
    API-->>Customer: Order Delivered Notification
```

---

### Journey C5: Reviews, Reorder, Cancellation, Refunds & All-Orders Support
- **Order Tracking & Cancellation (`/orders/:orderId`):** Customer views live lifecycle stages, Delivery OTP, reorder action, or cancels within eligible pre-preparation windows (with refund status shown if online payment applied).
- **Verified Customer Reviews:** Upon `DELIVERED`, customer submits food, packaging, and delivery ratings/reviews.
- **All-Orders Complaints Center & Support:** Customer can raise and track complaints (`MISSING_ITEMS`, `WRONG_ORDER`, `DELIVERY_DELAY`, `PAYMENT_ISSUE`, `QUALITY_PACKAGING`, `GENERAL_QUERY`) across **any** order status (`CONFIRMED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`, `REJECTED`), receiving notification updates (`en-IN` / `bn-IN`) and SLA resolution status.

---

## 2. Restaurant Partner Journeys (Module B — Gangasagar Partner)

### Journey R1: Registration, FSSAI Onboarding & Gangasagar Region Approval
```mermaid
flowchart TD
    A["Partner Visits /restaurant-panel"] --> B["Owner Registration & OTP Authentication"]
    B --> C["Business Info, Geolocation Pin (EPSG:4326) & Region Match (Region 2, 4, or 5)"]
    C --> D["Upload FSSAI Certificate + Seller Compliance & Bank Payout Docs"]
    D --> E["Submit Application for Admin Review"]
    E --> F{"Admin Approval?"}
    F -- Approved --> G["Outlet Activated & Visible in Active Region"]
    F -- Changes Requested / Rejected --> H["Owner Updates Docs & Resubmits"]
```

- **Key Steps:**
  1. Owner (`RESTAURANT_OWNER`) registers and authenticates via OTP/session.
  2. Enters legal business information (GSTIN/PAN, **FSSAI registration/licence number & future expiry date**) and uploads statutory compliance documents.
  3. Pins exact Gangasagar outlet coordinates (`[longitude, latitude]` in `EPSG:4326`) and associates the outlet with its active Phase 1 delivery region (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, or `region_4_kalibazar`).
  4. Configures bank account details for settlements and submits for Admin review (`/admin/restaurants`). Until approved (`APPROVED` + `ACTIVE`), the outlet cannot receive orders.

### Journey R2: Store Availability, Operating Hours & Menu Catalog Management
- **Availability & Hours (`/restaurant-panel/availability`):**
  - Partner toggles store Online/Offline status (e.g., busy shutdown or daily close) and configures opening/closing slots (`Asia/Kolkata`).
- **Menu Management (`/restaurant-panel/menu`):**
  - Manage menu categories, food items, **food photograph uploads**, descriptions, dietary classifications (`PURE_VEG`, `NON_VEG`, `EGG`), allergen declarations, customization groups (portion variants/add-ons), integer INR **paise** pricing, and instant single-click **Out-of-Stock** toggles.

### Journey R3: Incoming Order Workflow, Prep Time & Rider Handover (`/restaurant-panel/orders`)
1. Incoming order notification (visual queue + audio alert) arrives in **`Pending Acceptance`** state.
2. Partner reviews ordered items/customizations and chooses:
   - **Accept Order** with estimated preparation time (e.g., `15–25 mins`) -> moves to **`Accepted`** / **`Preparing`**.
   - **Reject Order** with mandatory reason code (e.g., `OUTLET_OUT_OF_STOCK` / kitchen closed) -> cancels cleanly and triggers customer notification (and refund if prepaid online).
3. Kitchen progresses status **`Preparing`** -> **`Ready for Pickup`**.
4. Partner views assigned Delivery Partner details (`DELIVERY_PARTNER` name, ETA, assignment status), verifies pickup handover with the rider (**`Picked Up`**), and inspects searchable historical orders.

### Journey R4: Sales Dashboard, Commissions, Settlements & Restaurant Support
- **Dashboard & Earnings (`/restaurant-panel/dashboard`, `/restaurant-panel/earnings`):**
  - Displays daily/weekly order volume, gross sales in INR, platform commission deductions, net restaurant payable across **Cash on Delivery (COD)** and optional online orders, and itemized payout **settlement records**.
- **Compliance & Support (`/restaurant-panel/profile`):**
  - Tracks FSSAI licence expiry notifications and allows restaurant owners/managers to raise operational/payout support tickets with Admin/Support teams (`SUPPORT_AGENT` / `FINANCE_ADMIN`).

---

## 3. Delivery Partner Journeys (Module C — Gangasagar Delivery Fleet)

### Journey D1: Rider Registration, OTP Auth, Region Preference & Admin Approval (`/delivery/profile`)
1. Partner registers via **Mobile OTP authentication** on `client/delivery-mobile`.
2. Completes rider profile, required vehicle information (`BICYCLE`, `ELECTRIC_SCOOTER`, `MOTORCYCLE`, `SCOOTER`), and identity/vehicle documentation (storing only legally/operationally necessary KYC references; avoiding unneeded sensitive identity collection).
3. Selects preferred active Gangasagar delivery region (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, or `region_4_kalibazar`).
4. Application enters Admin review (`/admin/riders`); **only `APPROVED` riders** can go online or receive jobs.

### Journey D2: Availability & Assignment Acceptance (`/delivery/dashboard`, `/delivery/assignments`)
1. Approved rider checks device battery/network readiness and toggles **`Online`** availability in an active Gangasagar region.
2. When an order reaches **`Preparing`** / **`Ready for Pickup`**, dispatch evaluates rider availability, region, active workload, and distance to send an assignment offer showing restaurant locality, drop area, estimated delivery payout, and **COD amount to collect** (if COD).
3. Rider accepts or declines within the countdown window (`45s`). Timeout or decline immediately frees the offer for automatic/manual reassignment without stalling the order.

### Journey D3: Pickup, Delivery OTP Verification & COD Collection (`/delivery/current-order`)
```mermaid
sequenceDiagram
    autonumber
    actor Rider as Delivery Partner
    participant App as Delivery App
    participant API as Shared Backend API
    actor Cust as Customer

    Rider->>App: Tap "Accept Assignment" -> Navigate to Restaurant
    Rider->>App: Tap "Arrive Pickup" & Confirm Package Pickup
    App->>API: POST /api/v1/delivery/assignments/:id/confirm-pickup
    API-->>Cust: Status: OUT_FOR_DELIVERY (Live Tracking when enabled)
    Rider->>Cust: Navigate to Drop Address & Read Instructions
    Rider->>App: Collect 4-digit Delivery OTP + Verify COD Amount Due
    Cust-->>Rider: Provides 4-digit Delivery OTP + Pays Cash (COD)
    Rider->>App: Tap "Complete Delivery & Record COD Collected"
    App->>API: POST /api/v1/delivery/assignments/:id/complete (OTP + COD Confirm)
    API->>API: Verify OTP -> Order DELIVERED -> Payment COLLECTED -> CashLedger Debit
```

- **Strict COD Invariant:** Cash collection can **never** be recorded when an order is merely accepted or picked up; backend completion enforces valid 4-digit Delivery OTP validation (max attempt lockout) before transitioning payment status to `COLLECTED` and debiting the rider's cash-outstanding balance idempotently.

### Journey D4: Cash Collected, Cash Handover, Earnings & Support (`/delivery/earnings`, `/delivery/history`)
- **Cash Balance & Handovers:** Rider views real-time breakdown of **Cash Collected**, **Cash Outstanding** (owed to Bhojora hub/cash reconciliation), and verified **Cash Handover / Settlement History**.
- **Earnings & History:** Inspects completed deliveries, delivery fee earnings, incentives, tips, and payout settlements.
- **Incident & SOS Reporting:** Raises delivery delays, unreachable customer, or vehicle/safety incidents directly linked to the active assignment (`/delivery/assignments/:id/incidents`).

---

## 4. Independent Inspector Journeys (Bhojora Inspect)

### Journey I1: Assignment & Geofenced On-Site Check-in
1. System dispatches scheduled inspection assignment (no self-selection to prevent collusion).
2. Inspector reviews outlet address and historical inspection reports.
3. Inspector arrives at restaurant premises.
4. App verifies inspector location is within **50 meters** of outlet geocoordinates before enabling the checklist.
5. Inspector signs in with the Restaurant Manager on duty.

### Journey I2: Structured Evidence-Backed Audit Execution
The inspector completes the standardized 6-category checklist:
1. **Food Storage & Temperature Control (25% weight):**
   - Cold storage temperature logs (Refrigerators ≤ 4°C, Freezers ≤ -18°C).
   - Separation of raw meats and ready-to-eat items.
   - Mandatory photo evidence of temperature probe.
2. **Personal Hygiene & Food Handling (20% weight):**
   - Hairnets, clean aprons, trimmed nails, glove usage.
   - Handwashing stations equipped with soap and running water.
3. **Cleaning, Sanitation & Pest Control (25% weight):**
   - Pest control contract validity and absence of rodent/cockroach droppings.
   - Cleanliness of food contact surfaces and grease traps.
   - *CRITICAL VIOLATION CHECK:* Active rodent or cockroach infestation in prep area immediately flags a `CRITICAL_FAIL`.
4. **Water & Raw Material Quality (15% weight):**
   - Potable water filtration system maintenance record.
   - FSSAI-compliant branded ingredients; absence of expired stock.
5. **Waste Management & Drainage (10% weight):**
   - Segregated foot-operated wet and dry waste bins.
   - Grease traps cleared and free from stagnation.
6. **Statutory Compliance & Records (5% weight):**
   - FSSAI license displayed prominently on wall.
   - Food handler medical fitness certificates on file.

### Journey I3: Tamper-Evident Evidence & Submission
- Every photo captured within the app is stamped with:
  - Exact UTC timestamp and Asia/Kolkata local time.
  - GPS latitude, longitude, and accuracy radius.
  - SHA-256 cryptographic hash calculated on device.
- Review and summary generated.
- Inspector and Restaurant Manager sign digitally on screen.
- Inspector submits report to the **Independent Review Queue**.
- *System Constraint:* Inspector cannot publish or approve their own report.

---

## 5. Reviewer & Admin Governance Journeys (Bhojora Control)

### Journey A1: Independent Inspection Verification
1. Independent Reviewer logs into `client/admin-web` with MFA.
2. Opens "Pending Inspection Reviews" queue.
3. Inspects submitted report against photo hashes and GPS boundaries.
4. Evaluates findings:
   - If acceptable: Approves report. The system calculates the final immutable safety score and publishes the public Trust Profile.
   - If findings indicate a critical violation: System immediately updates outlet status to `SUSPENDED` and triggers an urgent operational notice.
   - If evidence is blurry or incomplete: Rejects report back to inspector for re-visit.

### Journey A2: Marketplace Operations & Fraud Triage
- Real-time Kolkata dispatch monitor: Visual map showing active delivery riders, pending orders, and hot-spots.
- Manual intervention tools:
  - Reassign stuck delivery orders.
  - Cancel and trigger instant refund for delayed or damaged items with audit reason recording.
  - Reconcile daily payment gateway capture batches against bank settlements.

---

## 6. Edge Cases & Exception Matrix

| Persona | Scenario | System Handling |
| :--- | :--- | :--- |
| **Customer** | Price changes while item in cart | Server recalculates quote; flags price discrepancy before payment; requires customer consent. |
| **Customer** | Webhook arrives after browser redirect timeout | Order state machine reconciles asynchronously via webhook; notifies customer via push/SMS. |
| **Restaurant**| Out of stock during active preparation | Restaurant can request customer call via proxy or cancel specific item with automated partial refund. |
| **Delivery** | Customer unreachable at delivery location | Partner triggers "Customer Not Available" countdown (8 minutes); platform calls customer; if unfulfilled, return workflow initiated. |
| **Inspector** | Inspector loses internet in kitchen basement | Offline-first draft storage in SQLite/Encrypted device storage; syncs automatically upon regaining signal. |
| **Platform** | Severe weather (Kolkata monsoon / waterlogging) | Geofenced surge pricing or temporary zone shutdown with banner alert across customer surfaces. |
