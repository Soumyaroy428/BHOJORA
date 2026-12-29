# Phase 05 — Authentication & Authorization Audit (`CP-05.01`)

> **Scope:** Read-only inspection of the existing Identity, Auth/CSRF middleware, and RBAC implementation ahead of `CP-05.02`–`CP-05.15`. Zero runtime source files were modified in `CP-05.01`.

## 1. Existing Working Components

### Identity & Session Endpoints (`server/src/modules/identity/identity.routes.ts`)
- `POST /api/v1/auth/register` — Account creation + optional cookie session issuance.
- `POST /api/v1/auth/login` — Credential login with lockout protection.
- `POST /api/v1/auth/otp/send` & `POST /api/v1/auth/otp/verify` — SMS/Email OTP auth.
- `POST /api/v1/auth/refresh` — Refresh-token rotation (body or HttpOnly cookie with CSRF check).
- `POST /api/v1/auth/logout` & `POST /api/v1/auth/logout-all` — Session revocation + `Clear-Site-Data`.
- `GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/:sessionId`, `GET /api/v1/auth/logins`.
- `POST /api/v1/auth/forgot-password` & `POST /api/v1/auth/reset-password`.
- `GET /api/v1/users/me` & `PATCH /api/v1/users/me`.
- `POST /api/v1/auth/mfa/send` & `POST /api/v1/auth/mfa/verify` — Step-up MFA for privileged roles.

### Middleware & Policy (`server/src/middleware/auth.ts`, `server/src/modules/rbac/rbac.policy.ts`)
- Dual-mode auth: `Authorization: Bearer <token>` or HttpOnly cookies (`bhojora_access`, `bhojora_refresh`, `bhojora_csrf`, `sameSite: 'lax'`).
- `timingSafeEqual` double-submit CSRF token check + `Origin` allow-list enforcement on cookie mutations.
- Tenant-scoped outlet membership (`RESTAURANT_OWNER`, `RESTAURANT_MANAGER`, `KITCHEN_STAFF`).
- Step-up MFA guard (`assertMfaSatisfiedForRole`) for privileged admin roles.
- IDOR guard (`assertCustomerSelfOrSupport`) and rider job guard (`assertDeliveryJobAccess`).

### Existing Passing Auth Tests
- `server/tests/verify-auth-complete.test.js`
- `server/tests/verify-recovery-email.test.js`
- `server/tests/verify-security-audit.test.js`

## 2. Target Active Roles (Bhojora – Gangasagar Food Delivery)

| Role | Module | Purpose |
| :--- | :--- | :--- |
| `CUSTOMER` | Customer | Browse, manage addresses, cart, place/track COD orders |
| `RESTAURANT_OWNER` | Restaurant | Full outlet ownership, menu, orders, staff membership |
| `RESTAURANT_MANAGER` | Restaurant | Outlet ops, menu, orders, compliance read |
| `KITCHEN_STAFF` | Restaurant | Read outlet info, manage active orders |
| `DELIVERY_PARTNER` | Delivery Partner | Assigned jobs, status updates, own earnings |
| `SUPPORT_AGENT` | Admin / Support | Read orders, resolve support tickets |
| `OPS_ADMIN` | Admin | Outlet & region operations, suspensions, audit logs |
| `FINANCE_ADMIN` | Admin | COD settlements, refunds, audit logs |
| `SUPER_ADMIN` | Admin | Full platform governance, role assignment, overrides |

## 3. Residual Legacy References Requiring Cleanup (`CP-05.02`–`CP-05.15`)

Obsolete roles (`INSPECTOR`, `INSPECTION_REVIEWER`, `TRUST_ADMIN`) and permissions (`inspection:*`, `safety:score:publish`, `assertInspectionApprovalAllowed`) still exist in:

- **Core Auth / RBAC & Contracts:**
  - `server/src/modules/identity/identity.types.ts`
  - `server/src/modules/rbac/rbac.policy.ts`
  - `client/shared/contracts/auth.ts` *(also note: `OtpPurpose` omits `'mfa'` which exists on server)*
  - `client/shared/contracts/rbac.ts`
  - `client/shared/contracts/index.ts`
  - `client/shared/contracts/pilot.ts`
- **Server Modules Referencing Legacy Roles:**
  - `server/src/database/conventions.ts`
  - `server/src/database/migrations/phase02-business-model.ts` *(historical migration — keep intact)*
  - `server/src/modules/ai/ai.routes.ts`
  - `server/src/modules/analytics/analytics.routes.ts`
  - `server/src/modules/compliance/compliance.routes.ts`
  - `server/src/modules/compliance/compliance.types.ts`
  - `server/src/modules/delivery/delivery.service.ts`
  - `server/src/modules/integrations/integrations.routes.ts`
  - `server/src/modules/performance/performance.routes.ts`
  - `server/src/modules/privacy/privacy.routes.ts`
  - `server/src/modules/privacy/privacy.service.ts`
  - `server/src/modules/restaurant/restaurant.service.ts`
  - `server/src/modules/support/support.routes.ts`
  - `server/src/modules/support/support.service.ts`
- **Client Apps (`client/*/src/`):** Zero direct references found.
- **Test Suites Referencing Legacy Roles (7 files):**
  - `verify-checkpoint-01.test.js`
  - `verify-checkpoint-08.test.js`
  - `verify-checkpoint-15.test.js`
  - `verify-checkpoint-25.test.js`
  - `verify-checkpoint-26.test.js`
  - `verify-checkpoint-31.test.js`
  - `verify-checkpoint-32.test.js`

## 4. Cleanup & Hardening Status (`CP-05.01`–`CP-05.12`)

- **`CP-05.01` (`c38fb6f`):** Baseline auth/RBAC audit completed.
- **`CP-05.02` (`f26b2d2`):** Synced `OtpPurpose` in `client/shared/contracts/auth.ts` to include `'mfa'`; flagged Mongoose `enum: USER_ROLES` compatibility requirement.
- **`CP-05.03` (`b3f2d5d`):** Added `ACTIVE_USER_ROLES` (9 Gangasagar roles), `LEGACY_RETIRED_ROLES` (3 roles), and `isActiveUserRole()`; blocked new assignments to retired roles in `rbac.routes.ts` (`400`) while keeping historical DB read/save compatibility.
- **`CP-05.04` (`c773e21`):** Hardened `resolveActiveRole` in `rbac.policy.ts` to fall back past retired roles to active role / `'CUSTOMER'` and return `403` when explicitly activating a retired role via `X-Bhojora-Active-Role`.
- **`CP-05.05` (`808fca3`):** Revoked all permissions (`[]`) from `INSPECTOR`, `INSPECTION_REVIEWER`, and `TRUST_ADMIN` in both server & `@bhojora/shared` `ROLE_PERMISSION_MATRIX`; removed `'TRUST_ADMIN'` from `canAccessOutletScope`.
- **`CP-05.06` (`3b200f8`):** Removed legacy roles from `ai`, `analytics`, `compliance`, `integrations`, and `performance` route allow-lists; updated `verify-checkpoint-32`.
- **`CP-05.07` (`a6be6eb`):** Removed legacy roles from `delivery`, `privacy`, `restaurant`, and `support` services/routes; updated `verify-checkpoint-25` & `verify-checkpoint-26`.
- **`CP-05.08` (`9babdee`):** Trimmed `PRIVILEGED_MFA_ROLES` on server & `@bhojora/shared` to `['OPS_ADMIN', 'FINANCE_ADMIN', 'SUPER_ADMIN']`.
- **`CP-05.09` (`c563ea9`):** Confirmed **0** active legacy allow-lists remain across `server/src/`; added `server/tests/verify-phase05-auth-rbac.test.js` (47th suite).
- **`CP-05.10` (`d305d29`):** Removed unused `assertInspectionApprovalAllowed` helper; confirmed **0** legacy role/permission references across `client/*/src/`; full CI (`47/47` suites, 0 audit vulnerabilities) passed.
- **`CP-05.11`:** Added Cookie CSRF double-submit + `Origin` rejection checks and live HTTP guest-vs-protected boundary tests (`200` on `/geolocation/*`, `401` on `/users/me` & `/auth/logout`).
- **`CP-05.12`:** Synced this audit ledger with the completed implementation state (`CP-05.13`–`CP-05.15` remain for final Phase 05 Gate).
