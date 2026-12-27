# BHOJORA — Existing Repository Audit (Gangasagar Transformation Baseline)

**Phase:** `PHASE 00` (`CP-00.01`–`CP-00.20`)  
**Audit Date:** 2026-12-27  
**Status:** Owner Approved

---

## 1. Repository Root & Workspaces
- **Root Directories (`verify-repo-structure.test.js` enforced):** Strictly `docs/`, `client/`, `server/` (plus VCS `.git/`, `.github/`).
- **Root Runtime Pin:** Node.js `22.21.0` (`.nvmrc`, `.node-version`), npm workspaces (`package.json` `"workspaces"`).
- **Client Workspaces (`client/`):**
  - `client/shared` (`@bhojora/shared`): 30 shared TypeScript contract files (`contracts/`) + base tokens (`tokens/`).
  - `client/customer-web` (`@bhojora/customer-web`): React `19.3.1` + Vite `8.3.8` + Capacitor `8.6.2` Android wrapper.
  - `client/restaurant-web` (`@bhojora/restaurant-web`): React `19.3.1` + Vite `8.3.8` partner console (`KDS`, `ONBOARDING`, `ZONES`, `CATALOG`).
  - `client/delivery-mobile` (`@bhojora/delivery-mobile`): React `19.3.1` + Vite `8.3.8` dark-themed mobile rider web shell (monolithic 2,550-line `src/App.tsx`).
  - `client/admin-web` (`@bhojora/admin-web`): React `19.3.1` + Vite `8.3.8` admin control panel (`10` views).
  - `client/inspector-mobile` (`@bhojora/inspector-mobile`): Legacy inspection app (`UNMET DEPENDENCY` symlink warning in `npm ls`).
  - `client/customer-mobile`, `client/public`: Non-workspace static/asset placeholders.

## 2. Frontend Routing & Design Observations
- **Zero URL Routing:** All 5 SPAs render a single HTML entry (`index.html` -> `main.tsx` -> `App.tsx`) driven by React state/modals/tabs; zero `react-router` or `vercel.json` SPA rewrites exist.
- **Port Conflict:** Both `restaurant` vs `admin`? Wait — `admin-web` and `delivery-mobile` both bind Vite dev port `5175` and preview port `4175`.
- **Visual Identity:** `customer-web`, `restaurant-web`, and `admin-web` use warm Cream (`#F7F1E6`), Terracotta (`#8D352A`), Saffron (`#E4A746`), `Plus Jakarta Sans`, `Manrope`, and `Noto Sans Bengali`; `delivery-mobile` uses a divergent dark OKLCH palette and system UI fonts; `inspector-mobile` has no stylesheet.

## 3. Backend Monolith Architecture (`server/`)
- **Runtime & Libraries (`server/package.json`):** `express@5.3.0`, `mongoose@9.12.1`, `zod@4.6.7`, TypeScript `6.0.3` (`rootDir: src`, `outDir: dist`).
- **Modular Structure (`29` domains in `server/src/modules/`):** Uniform `<domain>.types.ts` / `<domain>.store.ts` (`Mongoose*Store` + `InMemory*Store`) / `<domain>.service.ts` / `<domain>.routes.ts` architecture exposing `237` routes under `/api/v1` (plus `/health` & `/ready`).
- **Infrastructure:** Centralized `validateEnv()` (`config/env.ts`), request IDs + JSON logger (`middleware/request-context.ts`), security headers + CORS (`middleware/security.ts`), error handler (`middleware/error-handler.ts`), and `createDatabaseManager` + `INITIAL_DATABASE_INDEXES`.

## 4. External Integrations & Test Suite Baseline
- **Payments:** Sandbox adapter only (`SANDBOX_RAZORPAY`, `SANDBOX_CASHFREE` supporting `UPI`, `CARD`, `NETBANKING`); **no live gateway SDK and no Cash on Delivery (COD) support**.
- **Notifications & OTP:** Email OTP/recovery uses `SmtpEmailOtpSenderAdapter` (`SMTP_HOST`); `notifications` runs on `InMemorySmsAdapter`, `InMemoryEmailAdapter`, and `InMemoryPushAdapter` without automatic calls from domain services (`orders`, `delivery`, `restaurant`).
- **File Storage:** `StorageScannerService` exists on `/integrations/storage/scan`; restaurant compliance upload tokens issue HMAC signatures + metadata without real S3/GCS binary uploads; catalog & delivery store URL strings only.
- **Automated Tests (`46` test files):** 44 Node assertion scripts in `server/tests/` (running against `InMemory*Store` only; zero real MongoDB query execution) + 2 `customer-web` TypeScript helper unit scripts; zero committed React component or E2E suites.
- **Gangasagar Geographic Status:** **Zero Gangasagar configuration files** exist yet; `KOLKATA_SERVICE_BOUNDS` (`minLat 22.3, minLng 88.1`) currently rejects all Gangasagar coordinates (`21.67–21.77° N, 88.07–88.10° E`).
