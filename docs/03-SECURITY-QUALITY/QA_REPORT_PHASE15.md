# BHOJORA — Phase 15 Quality Assurance Report (`CP-15.01`)

**Checkpoint:** `CP-15.01` (Automated QA Audit)  
**Date:** 2026-12-31  
**Baseline Commit:** `b7ac75c` (`Phase 14` closed)

## 1. Automated Gate Matrix

| Check | Result | Findings |
| :--- | :--- | :--- |
| `npm run format:check` | `WARN (2 files)` | All tracked application code passes. Only `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` (untracked tool artifact) and `client/customer-mobile/package.json` flagged. |
| `npm run lint` | `WARN (1 untracked file)` | **0 errors / 0 warnings** across `client/` and `server/`. All 5 ESLint errors are inside untracked `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`. |
| `npm run typecheck` (`6/6` workspaces) | `PASS` | Verified at `CP-14.04` (`b7ac75c`). |
| `npm run build` (`6/6` workspaces) | `PASS` | Verified at `CP-14.04` (`b7ac75c`). |
| Standalone `customer-mobile` `tsc` | `PASS` | Verified at `CP-14.04` (`b7ac75c`). |
| `npm test` (`53/53` backend suites) | `PASS` | All 53 suites passed at `CP-14.04` (`b7ac75c`), incl. auth/RBAC, geo/serviceability, COD orders, dispatch, COD finance, restaurant isolation & notification triggers. |
| `npm run security:secrets` | `PASS` | Clean across `618` files. |
| `npm audit --omit=dev` | `WARN (2 moderate)` | Transitive `glob` (`9.2.0 - 15.0.13`) via `rimraf` (`6.0.0 - 6.1.4`). Fix available via `npm audit fix`. Zero high/critical advisories. |

## 2. Cross-App Fake Data & Legacy String Scan

Scanned all `.ts`/`.tsx` files in `customer-web`, `restaurant-web`, `admin-web`, `delivery-mobile`, and `customer-mobile` for:
`HDFC202611228812 | Trust Card | Food Trust Score | Lab Test | Salt Lake Sector V | TRUST_SAFETY_ADMIN | user-scalable=no | Pending Phase 11`

- **`0` hits** for fake IMPS UTRs, `Trust Card`, `Food Trust Score`, `Lab Test`, `TRUST_SAFETY_ADMIN`, `user-scalable=no`, or `Pending Phase 11`.
- **`2` legacy locality hits:**
  1. `client/customer-web/src/lib/cartHelpers.ts:63` — legacy sample preset (`Salt Lake Sector V`, `Park Street`, `Ballygunge`, `city: 'Kolkata'`) used by the web cart helper.
  2. `client/admin-web/src/components/ZoneGovernancePanel.tsx:50` — intentional default inside the legacy `/api/v1/admin/zones` override form.

## 3. Recommended Phase 15 Remediation (`CP-15.02`–`CP-15.03`)

- **`CP-15.02`:** Fix `client/customer-mobile/package.json` formatting and evaluate `npm audit fix` (only minor/non-breaking bump for `glob`/`rimraf`, re-verifying `53/53` suites); ignore `.github/modernize/` only if desired by owner (not touched automatically). Note `cartHelpers.ts` legacy web presets — leave untouched unless `customer-web` tests expect Kolkata presets (verify before editing).
- **`CP-15.03`:** Phase 15 Gate — verify clean `format:check` (excluding untracked tool files), `lint`, `6/6` typecheck & builds, `53/53` suites, `security:secrets`, and document honest manual/live-device test gaps (real GPS, SMS OTP, live MongoDB Atlas, browser E2E across 4 modules → Phase 16–17).

## 4. Explicit Limitations (Not Tested in Automated CI)
- Live physical Android APK GPS / `expo-location` & camera/file permissions (`CP-06.27`).
- Live multi-browser E2E flows across all 4 web portals + MongoDB Atlas transactions.
- Live SMS/WhatsApp OTP delivery (sandbox `InMemorySmsAdapter` only; scheduled Phase 17).
- Production object storage uploads (S3/R2 signed URLs; scheduled Phase 17).
