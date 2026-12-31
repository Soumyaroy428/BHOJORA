# BHOJORA — Gangasagar Production Readiness & Launch Checklist (`CP-17.01`)

**Checkpoint:** `CP-17.01`  
**Date:** 2026-12-31  
**Baseline:** Phases `00`–`16` `APPROVED` (`54/54` backend test suites, `6/6` workspace typechecks & builds, standalone `customer-mobile` `tsc`, `0` `npm audit` vulnerabilities, `620`-file secret scan clean).

---

## 1. Automated Code & Build Readiness (`READY`)

| Area | Status | Evidence |
| :--- | :--- | :--- |
| Monorepo Build & Typecheck | `READY` | `6/6` workspaces + standalone `customer-mobile` (`tsc --noEmit`) green |
| Automated Test Coverage | `READY` | **54/54** backend suites green (incl. auth/RBAC, geo/serviceability, COD orders, Gangasagar dispatch, COD finance/ledger, restaurant isolation, notification triggers, and full Gangasagar E2E across Regions 2, 4 & 5) |
| Security & Secret Hygiene | `READY` | `npm audit` (`0` vulnerabilities), `security:secrets` (`620` files clean), MFA-enforced finance/admin routes, zero fake IMPS/UTR or client-trusted totals |
| SEO, Accessibility & Error Boundaries | `READY` | Gangasagar metadata + JSON-LD + `sitemap.xml` on `customer-web`; `noindex, nofollow` + `Disallow: /` on internal apps; pinch-zoom restored; `AppErrorBoundary` wrapping all 4 web SPAs |
| Standalone Customer Android APK | `BUILT` | `Desktop\Bhojora-Customer-v0.1.0-arm64.apk` (`25.63 MB`, `arm64-v8a`, R8/Hermes, baked `https://bhojora-backend.onrender.com/api/v1`; rebuilt from `99ac15d`, compatible with Phases 10–16 because mobile source was untouched) |

---

## 2. Deployment & Infrastructure Configuration (Grounded in `render.yaml` & `.env.example`)

- **Backend Service (`render.yaml`):**
  - `NODE_ENV=production`, `NODE_VERSION=22.21.0`, `APP_TIMEZONE=Asia/Kolkata`, `DEFAULT_CITY_CODE=GANGASAGAR`, `DEFAULT_CURRENCY=INR`, `healthCheckPath=/health`.
  - Required secrets (`sync: false` / `generateValue: true`): `MONGODB_URI`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PAYMENT_WEBHOOK_SECRET`.
  - `CORS_ALLOWED_ORIGINS` lists all 4 Vercel domains (`customer-web-phi-ten.vercel.app`, `restaurant-web-liard-seven.vercel.app`, `bhojora-partner.vercel.app`, `bhojora-admin.vercel.app`, `delivery-mobile.vercel.app`).
  - **Minor config drift noticed:** `.env.example` line 6 still shows `DEFAULT_CITY_CODE=KOLKATA` (`render.yaml` correctly sets `GANGASAGAR`). Update `.env.example` during final config polish if desired.
  - **Scaling note:** `render.yaml` uses `plan: free` (cold-start latency ~30–60s). Upgrade to a paid always-on instance before live customer traffic.

---

## 3. Mandatory Pre-Launch External & Operational Gates (`PENDING OWNER ACTION`)

These items **cannot** be completed or faked by code alone and must be configured/verified by the project owner prior to public launch:

1. **Real SMS / WhatsApp OTP Provider (`CP-17.07` / `CP-17.09`):**
   - Current repo uses `InMemorySmsAdapter` / `InMemoryEmailAdapter` / `InMemoryPushAdapter`.
   - Provision DLT-registered Indian SMS (or WhatsApp) gateway credentials and optional `SMTP_*` keys before onboarding real customers/riders.
2. **Private Object Storage (`CP-17.08`):**
   - Configure `S3_BUCKET_PRIVATE` / `S3_REGION=ap-south-1` (or S3-compatible R2) for real restaurant FSSAI documents and food photography uploads (currently `https://` photo URLs supported in `MenuCatalogPanel`).
3. **Database Backup, Indexes & Rollback (`CP-17.04` / `CP-17.05`):**
   - Enable automated MongoDB Atlas replica-set snapshots & point-in-time recovery.
   - Run `npm run db:indexes --workspace=@bhojora/server` on staging/production to verify `2dsphere` geospatial indexes.
   - Run `db:migrate:phase02` in dry-run first (`--apply` only after backup verification).
4. **Custom Domain, SSL & Canonical URLs (`CP-17.12`):**
   - Confirm whether production public domain is `https://bhojora.in/` (currently used in `customer-web` `canonical`, `sitemap.xml`, and `robots.txt`); update if another domain is selected.
   - Consider resizing `logo.png` (`693 KB`) to `192x192` / optimized `512x512` maskable PWA icons for faster installs on coastal 3G/4G networks.
5. **Physical Device & 4-Portal Browser Smoke Test (`CP-06.27` / `CP-17.19`):**
   - Test Android APK on a real device in Gangasagar for foreground GPS permission, `GangasagarPinPad`, and live COD checkout against Render + Atlas.
   - Walk through Restaurant Partner, Delivery Partner, and MFA-verified Admin COD handover flows on live HTTPS URLs.
6. **Legal, FSSAI & COD Operations SOP (`CP-17.13` / `CP-17.16`):**
   - Verify FSSAI e-commerce FBO obligations, Privacy Policy, Terms & Refund Policy copy with legal counsel.
   - Establish daily Rudranagar Bazar Hub cash-handover reconciliation SOP using Admin `FinanceSettlementPanel` (`MATCHED` / `DISCREPANT` audit trail) and never activate `kachuberia` or `chemaguri_dhablat` without explicit approval.
7. **Repository Hygiene:**
   - Remove or gitignore untracked `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` so root `npm run format:check` and `npm run lint` exit `0` cleanly.
   - Keep `inst_user_settings.tmp` untracked/outside commits.

---

## 4. Current Launch Readiness Verdict

- **Engineering / Codebase Readiness:** **READY** (Phases `00`–`16` verified, `54/54` suites green, `0` known critical/high security bugs).
- **Public Launch Readiness:** **CONDITIONAL** — blocked strictly on Section 3 external credentials/ops gates (real SMS OTP, S3 storage, Atlas backups, live device/4-portal smoke test, legal/FSSAI sign-off, and Render always-on plan).
