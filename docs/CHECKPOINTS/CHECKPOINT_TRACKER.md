# BHOJORA — Master Checkpoint Tracker (Gangasagar Transformation)

**Allowed Statuses (Part 12):** `NOT_STARTED` | `READY_FOR_REVIEW` | `APPROVED_FOR_IMPLEMENTATION` | `IN_PROGRESS` | `TESTING` | `FIX_REQUIRED` | `READY_FOR_APPROVAL` | `APPROVED` | `BLOCKED`

---

## Phase 00 — Existing Repository Audit (`COMPLETE & APPROVED`)

| Checkpoint ID | Checkpoint Name | Status | Implementation Date | Test Status | Review Status | Owner Approval | Git Status | Related Files | Outstanding Issues |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CP-00.01` | Inspect repository structure | `APPROVED` | 2026-12-27 | Read-only verified | Complete | Approved | Pending commit | `package.json`, `render.yaml`, `.github/workflows/ci.yml` | No Gangasagar JSON in repo; untracked `inst_user_settings.tmp` |
| `CP-00.02` | Identify existing frontend framework & version | `APPROVED` | 2026-12-27 | `npm ls` verified | Complete | Approved | Pending commit | `client/*/package.json`, `capacitor.config.ts` | Port `5175` collision; `inspector-mobile` unlinked warning |
| `CP-00.03` | Inspect existing frontend routes & layouts | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `client/*/src/App.tsx`, `Header.tsx` | Zero URL routers across all 5 SPAs |
| `CP-00.04` | Inspect existing UI components & styling system | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `client/shared/tokens/*`, `app.css`, `styles.css` | `delivery-mobile` uses dark OKLCH theme; no shared UI kit |
| `CP-00.05` | Inspect backend framework & architecture | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `server/src/index.ts`, `server/src/app.ts` | Store wiring redundancy; gateway-only capture hook |
| `CP-00.06` | Inspect existing APIs & services | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `server/src/modules/*/*.routes.ts`, `contracts/api.ts` | 237 routes found; zero native COD endpoints |
| `CP-00.07` | Inspect authentication & authorization | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `middleware/auth.ts`, `rbac.ts`, `identity/*` | No live SMS OTP adapter; Trust roles in RBAC matrix |
| `CP-00.08` | Inspect database models & indexes | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `server/src/database/*`, `modules/*/*.store.ts` | 5 stores bind global `mongoose.model()` |
| `CP-00.09` | Inspect file storage & image upload systems | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `storage-scanner.ts`, `restaurant.service.ts` | Signed upload tokens without live S3/GCS binary bucket |
| `CP-00.10` | Inspect existing payment integrations | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `payments.adapter.ts`, `finance.service.ts`, `CartCheckoutDialog.tsx` | Online sandbox only; no COD / `CashLedger` |
| `CP-00.11` | Inspect notification integrations | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `notifications.adapters.ts`, `notifications.service.ts` | In-memory stubs; 0 automatic triggers from `orders`/`delivery` |
| `CP-00.12` | Inspect deployment & environment config | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `env.ts`, `.env.example`, `vercel.json`, `render.yaml` | Missing Vercel SPA rewrites; `KOLKATA` defaults |
| `CP-00.13` | Inspect automated tests & coverage | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `server/tests/*`, `client/customer-web/tests/*` | Zero live MongoDB or React component/E2E tests |
| `CP-00.14` | Identify Bhojora Trust & lab dependencies | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `inspector/*`, `inspection/*`, `safety/*`, UI files | 0 lab booking modules; Trust flags embedded in core commerce |
| `CP-00.15` | Identify Salt Lake-specific assumptions | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `outlet.geo.ts`, `customer.types.ts`, `deliveryGraph.ts` | `KOLKATA_SERVICE_BOUNDS` rejects Gangasagar coordinates |
| `CP-00.16` | Prepare complete existing-feature inventory | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `docs/02-EXECUTION-AGENTS/EXISTING_FEATURES_INVENTORY.md` | None |
| `CP-00.17` | Prepare old-to-new business model mapping | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `docs/01-CORE-PLANNING-DESIGN/OLD_TO_NEW_BUSINESS_MODEL_MAPPING.md` | None |
| `CP-00.18` | Identify reusable code & technical debt | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `docs/01-CORE-PLANNING-DESIGN/REPOSITORY_AUDIT.md` | Monolithic UI files & helper duplication |
| `CP-00.19` | Identify security & migration risks | `APPROVED` | 2026-12-27 | Inspected | Complete | Approved | Pending commit | `docs/03-SECURITY-QUALITY/SECURITY_AUDIT.md`, `RISKS_AND_DEPENDENCIES.md` | Missing `orderStore` in `DeliveryService` (`index.ts`) |
| `CP-00.20` | Prepare transformation roadmap | `APPROVED` | 2026-12-27 | Verified | Complete | Approved | Pending commit | `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | Gangasagar JSON awaited before Phase 04 |

---

## Phase 01 — Product & System Architecture (`IN PROGRESS`)

| Checkpoint ID | Checkpoint Name | Status | Implementation Date | Test Status | Review Status | Owner Approval | Git Status | Related Files | Outstanding Issues |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CP-01.01` | Finalize product scope | `APPROVED` | 2026-12-27 | Format & repo checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/PRD.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.02` | Define all four application modules | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/02-EXECUTION-AGENTS/FEATURES.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.03` | Define user roles and permissions | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/03-SECURITY-QUALITY/USER_ROLES_AND_PERMISSIONS.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.04` | Define customer journey | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/USER_JOURNEYS.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.05` | Define restaurant journey | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/USER_JOURNEYS.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.06` | Define delivery partner journey | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/USER_JOURNEYS.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.07` | Define administrator journey | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/USER_JOURNEYS.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.08` | Define end-to-end ordering workflow | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/ORDER_WORKFLOW.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.09` | Define COD workflow | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/COD_AND_FINANCE.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.10` | Define restaurant commission model | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/BUSINESS_RULES.md`, `docs/01-CORE-PLANNING-DESIGN/COD_AND_FINANCE.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.11` | Define delivery fee model | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/BUSINESS_RULES.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.12` | Define cancellation and refund rules | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/BUSINESS_RULES.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.13` | Define serviceability rules | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/BUSINESS_RULES.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.14` | Define order state machine | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/ORDER_WORKFLOW.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.15` | Design system architecture | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/ARCHITECTURE.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.16` | Define API architecture | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/API.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.17` | Define database relationships | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/DATABASE.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.18` | Define notification architecture | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/NOTIFICATION_SYSTEM.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.19` | Define integration dependencies | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/03-SECURITY-QUALITY/INTEGRATIONS.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-01.20` | Document architectural decisions | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/ADRS.md`, `docs/INDEX.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-02.01` | Create new Bhojora business config | `APPROVED` | 2026-12-27 | Format, build, typecheck & unit tests passed | Self-reviewed | Approved | Committed | `client/shared/contracts/business-config.ts`, `client/shared/contracts/index.ts`, `server/src/config/env-types.ts`, `server/src/config/env.ts`, `server/src/config/business-config.ts`, `server/tests/verify-business-config.test.js`, `server/package.json`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-02.02` | Identify obsolete laboratory-testing modules | `APPROVED` | 2026-12-27 | Format & doc checks passed | Self-reviewed | Approved | Committed | `docs/01-CORE-PLANNING-DESIGN/OLD_TO_NEW_BUSINESS_MODEL_MAPPING.md`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-02.03` | Remove old Trust Card frontend dependencies | `APPROVED` | 2026-12-27 | Format, lint, typecheck, build & tests passed | Self-reviewed | Approved | Committed | `client/customer-web/src/components/RestaurantProfileDialog.tsx`, `client/customer-web/src/App.tsx`, `client/customer-web/src/components/KitchenDiscovery.tsx`, `client/customer-web/src/lib/restaurantProfileHelpers.ts`, `client/customer-web/tests/customerFeatures.test.mjs`, `server/tests/verify-checkpoint-03.test.js`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | Obsolete `TrustProfileDialog.tsx` & `qrCode.ts` removed |
| `CP-02.04` | Remove Trust Score business logic | `APPROVED` | 2026-12-28 | Format, lint, typecheck, build & tests passed | Self-reviewed | Approved | Committed | `server/src/modules/discovery/discovery.service.ts`, `server/src/modules/rbac/rbac.routes.ts`, `server/src/modules/rbac/rbac.store.ts`, `server/src/modules/analytics/analytics.service.ts`, `server/src/modules/performance/performance.service.ts`, `server/src/modules/ai/ai.adapter.ts`, `server/tests/verify-checkpoint-08.test.js`, `server/tests/verify-checkpoint-13.test.js`, `server/tests/verify-checkpoint-31.test.js`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-02.05` | Remove laboratory testing APIs | `APPROVED` | 2026-12-28 | Format, lint, typecheck, build & full `npm test` passed | Self-reviewed | Approved | Committed | `server/src/app.ts`, `server/src/index.ts`, `server/src/modules/governance/governance.service.ts`, `server/src/modules/rbac/rbac.routes.ts`, `server/src/modules/analytics/analytics.routes.ts`, `server/package.json`, `docs/01-CORE-PLANNING-DESIGN/openapi.json`, `server/tests/verify-checkpoint-03.test.js`, `server/tests/verify-checkpoint-06.test.js`, `server/tests/verify-checkpoint-08.test.js`, `server/tests/verify-checkpoint-17.test.js`, `server/tests/verify-checkpoint-25.test.js`, `server/tests/verify-checkpoint-26.test.js`, `server/tests/verify-checkpoint-31.test.js`, `server/tests/verify-customer-features.test.js`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | Removed `modules/inspection`, `modules/inspector`, `modules/safety` & `verify-checkpoint-21..24` |
| `CP-02.06` | Remove obsolete trust-related filters | `APPROVED` | 2026-12-28 | Format, lint, typecheck, build & full `npm test` passed | Self-reviewed | Approved | Committed | `client/shared/contracts/discovery.ts`, `server/src/modules/discovery/discovery.types.ts`, `server/src/modules/discovery/discovery.routes.ts`, `server/src/modules/discovery/discovery.service.ts`, `client/customer-web/src/components/KitchenDiscovery.tsx`, `client/customer-web/src/App.tsx`, `server/tests/verify-checkpoint-13.test.js`, `docs/CHECKPOINTS/CHECKPOINT_TRACKER.md` | None |
| `CP-02.07` | Remove old trust-related notifications | `READY_FOR_REVIEW` | — | — | Plan presented | Pending | Unmodified | — | Awaiting owner plan approval |
| `CP-02.08`–`02.15` | Remaining Phase 02 checkpoints | `NOT_STARTED` | — | — | — | Pending | — | — | Sequential execution after `CP-02.07` |

## Future Phases Summary (`02–17`)

| Phase Range | Phase Name | Status | Dependency Gate |
| :--- | :--- | :--- | :--- |
| `Phase 02` (`CP-02.01–02.15`) | Business Model Transformation | `IN_PROGRESS` | Phase 01 approved (`CP-01.01–01.20`) |
| `Phase 03` (`CP-03.01–03.15`) | Design System & Frontend Foundation | `NOT_STARTED` | Requires Phase 02 approval |
| `Phase 04` (`CP-04.01–04.20`) | Gangasagar Geolocation Engine | `NOT_STARTED` | Requires Phase 03 approval + Gangasagar JSON |
| `Phase 05` (`CP-05.01–05.15`) | Authentication & Authorization | `NOT_STARTED` | Requires Phase 04 approval |
| `Phase 06–08` | Customer, Restaurant & Delivery Apps | `NOT_STARTED` | Sequential phase approvals |
| `Phase 09–11` | Order Engine, Dispatch & COD Finance | `NOT_STARTED` | Sequential phase approvals |
| `Phase 12–14` | Admin Dashboard, Notifications & SEO/PWA | `NOT_STARTED` | Sequential phase approvals |
| `Phase 15–17` | QA, End-to-End Validation & Production Launch | `NOT_STARTED` | Sequential phase approvals |
