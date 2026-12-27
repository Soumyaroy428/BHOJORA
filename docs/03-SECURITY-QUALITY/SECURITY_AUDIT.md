# BHOJORA — Phase 00 Security Audit Report

**Phase:** `PHASE 00` (`CP-00.07`, `CP-00.12`, `CP-00.19`)  
**Status:** Baseline Security Assessment Completed (Remediation Scheduled in Phases 02–15)

---

## 1. Verified Security Controls Already Present
- **Password & Secret Hygiene:** Scrypt (`N=16384, r=8, p=1, keyLen=64`) with constant-time dummy verification (`verifyDummy`); secret tokens hashed via HMAC-SHA256; startup `validateEnv()` rejects placeholder secrets and wildcard `*` CORS origins.
- **Session & CSRF Hardening:** HS256 JWT (`iss: 'bhojora-api'`, `aud: 'bhojora-clients'`), refresh token rotation (`fam`/`gen`), 4-failure 1h account lockout, optional `HttpOnly` cookie sessions (`bhojora_access`, `bhojora_refresh`) with double-submit `X-Csrf-Token` + Origin checks.
- **Authorization & Audit:** 28 granular RBAC permissions (`rbac.policy.ts`), mandatory MFA enforcement (`assertMfaSatisfiedForRole`) for privileged roles, immutable `audit_logs`, and PII redaction across notification bodies (`sanitizeNotificationContent`).
- **Financial & Upload Controls:** Server-authoritative INR paise quotes (`pricing.math.ts`), webhook HMAC-SHA256 + 300s replay cutoff, raw PAN/CVV/expiry rejection (`FORBIDDEN_RAW_CARD_FIELDS`), and `StorageScannerService` binary/XSS payload validation.
- **Security Headers & CI Scanning:** HSTS, `X-Frame-Options: DENY`, strict CSP on Render API (`default-src 'none'`) and Vercel SPAs (`default-src 'self'`), plus `secret-scan.js`.

## 2. Critical & High Risks Discovered During Phase 00 Audit
| ID | Severity | Finding | Remediation Target |
| :--- | :--- | :--- | :--- |
| **SEC-01** | **CRITICAL** | **`DeliveryService` misses `orderStore` in `startServer()` ([index.ts#L340-L347](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/server/src/index.ts#L340-L347)):** In live mode `expectedOtp` evaluates to `null`, allowing `completeDelivery` to skip OTP check and skip transitioning order to `DELIVERED`. | **Phase 09 / 10:** Inject `orderStore` in `index.ts` and fail closed (`404`/`500`) if order/OTP cannot be resolved. |
| **SEC-02** | **HIGH** | **5 Mongoose stores bind to global `mongoose.model()`:** `finance`, `promotions`, `compliance`, `pilot`, `expansion` bypass `dbManager`'s managed `connection`. | **Phase 06 / 11:** Bind all active stores strictly to `mongoConnection`. |
| **SEC-03** | **HIGH** | **Zero COD Fraud / Duplicate Collection Controls:** No atomic `PENDING -> COLLECTED` payment state, idempotent cash ledger entry, or rider cash reconciliation exists yet. | **Phase 11:** Enforce OTP-gated atomic COD collection, idempotency keys, and `CashLedger`. |
| **SEC-04** | **MEDIUM** | **Client `localStorage` Token Surface (`customer-web`):** Auth session stored in `localStorage` exposes Bearer tokens to XSS unless cookie/memory rotation is enforced consistently. | **Phase 05:** Standardize session transport (`HttpOnly` + CSRF or short-lived memory access token). |
| **SEC-05** | **MEDIUM** | **Unwired Upload Malware Scanner & Missing Live SMS Gateway:** `StorageScannerService` is standalone rather than gating live S3/GCS uploads; Mobile OTP falls back to sanitized logs without an SMS provider. | **Phase 05 / 07 / 13:** Wire SMS OTP gateway & inline upload virus/MIME verification before object storage PUT. |
| **SEC-06** | **LOW** | **Doc vs Crypto Drift:** `THREAT_MODEL_AND_SECURITY_SIGN_OFF.md` references Argon2id while `identity.crypto.ts` runs Scrypt (`N=16384`). | **Phase 01 / 05:** Align security documentation to verified implementation. |
