# BHOJORA — Old-to-New Business Model Mapping (Food Trust -> Gangasagar Marketplace)

**Phase:** `PHASE 00` (`CP-00.14`, `CP-00.15`, `CP-00.17`)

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
