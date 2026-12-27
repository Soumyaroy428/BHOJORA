# BHOJORA — Integration Dependencies & Provider Resilience

**Checkpoint:** `CP-01.19` — Define integration dependencies  
**Scope:** External Providers, Circuit Breakers, Local Fallbacks & Credential Gates across Gangasagar Modules A–D  
**Related Specs:** [ARCHITECTURE.md](../01-CORE-PLANNING-DESIGN/ARCHITECTURE.md) · [NOTIFICATION_SYSTEM.md](../01-CORE-PLANNING-DESIGN/NOTIFICATION_SYSTEM.md) · [COD_AND_FINANCE.md](../01-CORE-PLANNING-DESIGN/COD_AND_FINANCE.md)

---

## 1. Integration Principles

1. **Adapter Isolation:** Wrap every external vendor behind an explicit domain adapter and `IntegrationsService` (`server/src/modules/integrations/integrations.service.ts`).
2. **Server-Side Secrets Only:** Never expose provider API keys, webhook signing secrets, or service-account tokens in Vite client bundles (`client/*`) or Git commits.
3. **Zero Fake Success in Production:** Absent or misconfigured credentials must return clean configuration/provider errors rather than silently simulating successful OTP, SMS, WhatsApp, or payment transactions (`Part 11 Rule 19`).
4. **Circuit Breakers & Local Fallbacks:** Provider outages or quota caps must never corrupt `Order`, `Payment`, or `CashLedger` invariants.
5. **Webhook & Replay Verification:** When optional online payment or provider webhooks are enabled, enforce HMAC signature verification and bounded replay windows (`DEFAULT_WEBHOOK_REPLAY_WINDOW_SECONDS = 300`).

---

## 2. Integration Dependency & Resilience Matrix

| Provider / Dependency | Code Identifier (`integrations.service.ts`) | Used By Modules | Circuit Breaker / Resilience (`IntegrationsService`) | Offline / Degraded Fallback | Target Phase & Gate |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Maps, Geocoding & Routing** | `GOOGLE_MAPS` (`MapsResilienceService`) | A (Location Picker), B (Outlet Geo), C (Nav), D (Region Map) | Quota tracking + `CircuitBreaker` | Local Gangasagar GeoJSON polygons + Haversine centre lookup (`R2/R4/R5`); distance-slab fallback | Phase 04 & Phase 06 (API key restricted) |
| **Mobile OTP & Transactional SMS** | `SMS_NOTIFICATION` (`SmsAdapter`) | A, B, C (Login OTP, Delivery OTP, Order Alerts) | `failureThreshold: 4`, `resetTimeoutMs: 15000`, `ResilientRetryQueue` | `InApp` notification delivery + retry queue; test sandbox uses `InMemorySmsAdapter` only in dev/test | Phase 05, 13 & `CP-17.07` |
| **Push Notifications (FCM)** | `PUSH_NOTIFICATION` (`PushAdapter`) | A, B, C (Incoming order / job alerts) | `failureThreshold: 4`, `resetTimeoutMs: 15000` | Fall back to `IN_APP` polling / `SMS` for critical alerts | Phase 13 & `CP-17.09` |
| **WhatsApp Business *(Optional)*** | `WHATSAPP` *(Phase 13 adapter extension)* | A, B, C (Order & assignment alerts) | Queued retry + rate-limit protection | Fall back cleanly to `SMS` + `IN_APP` when disabled or unconfigured | Phase 13 (`CP-13.12`) |
| **Email (SMTP / Transactional)** | `EmailAdapter` | B, D (Onboarding, settlements, finance alerts) | Retry queue on transient `ECONNRESET` | Surface inbox notice in portal dashboard | Phase 05 & 13 |
| **Object Storage (Food/KYC Docs)** | `OBJECT_STORAGE` (`StorageScannerService`) | B (Food/Menu photos, FSSAI docs), C (Vehicle/KYC docs) | `failureThreshold: 3`, `resetTimeoutMs: 10000` | Signed upload URLs; strict MIME/size/malware scan; private vs public CDN bucket separation | Phase 07, 08 & `CP-17.08` |
| **Online Payment Gateway *(Optional)*** | `PAYMENT_GATEWAY` (`razorpay-payments`) | A (Checkout), D (Refunds/Settlements) | `failureThreshold: 3`, `resetTimeoutMs: 12000`, `WebhookObservabilityService` | **Disabled by default (`onlinePaymentsEnabled: false`)**; COD operates with zero gateway dependency | Optional post-COD architecture |
| **Core Database & Hosting** | MongoDB Atlas (`ap-south-1`), Express Host (Render), Web Static/SPA (Vercel) | All Modules (A–D) | Connection pooling + health readiness probes + TLS/SSL | Continuous oplog snapshots & restore drills (`DATABASE.md`) | Active Baseline & Phase 17 |

---

## 3. Domain-Specific Integration Rules

### 3.1 Maps, Coordinates & Coastal Connectivity
- Google Maps API keys used in client map pickers must be HTTP-referrer restricted, while server-side geocoding/distance matrix keys must be IP/service-restricted with billing quota alerts.
- Core Gangasagar serviceability (`region_2_krishnanagar`, `region_5_rudranagar_bazar`, `region_4_kalibazar`) must evaluate **independently** against persisted MongoDB/GeoJSON region definitions so an external Maps outage or quota cap (`>= 100%`) never blocks local checkout.

### 3.2 File Uploads & Compliance Privacy
- **Public Approved Bucket:** Serves menu item thumbnails, dish photos, and approved restaurant listing images via CDN caching.
- **Private Restricted Vault:** Stores FSSAI licences, PAN/GST/bank payout documents, and delivery vehicle/license uploads with `isPublic: false` and time-limited signed URLs only for document owners and authorized Admins.

### 3.3 Optional Online Payment & Future Extensibility
- COD requires zero third-party PSP uptime. Should optional UPI/Card online payments be enabled later, commercial RBI/marketplace terms, tokenized/no-raw-card rules (`ZERO_RAW_CARD_SECURITY_NOTICE`), signed webhooks, and automated reconciliation must be verified before toggling on.
- Future marketplace protocols (e.g., ONDC) remain out of Gangasagar Phase 1 scope until separate business/legal feasibility approval.

---

## 4. Phase 02 Deprecation Boundary

- **Inspection, Trust AI & IoT Removal (`CP-02`):** References in legacy integrations to food-safety inspection evidence vaults, `AI_GATEWAY` kitchen hygiene scoring assistance, and kitchen IoT temperature/calibration sensor streams are **deprecated** per Part 1.3. `AI_GATEWAY` circuit-breaker slots are retained strictly if general marketplace search/support tooling is later approved without any food-trust scoring.
