# BHOJORA Gangasagar — User Roles, Permissions & Isolation Matrix

**Checkpoint:** `CP-01.03` (Define user roles and permissions)  
**Baseline Reference:** [AUTH.md](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/docs/03-SECURITY-QUALITY/AUTH.md), [rbac.policy.ts](file:///c:/Users/soumy/OneDrive/Desktop/BHOJORA/server/src/modules/rbac/rbac.policy.ts)

---

## 1. Canonical Role Set (9 Active Marketplace Roles + Guest)

Public sign-up (`POST /api/v1/auth/register`) always assigns **`CUSTOMER`** only. Partner, Rider, Support, and Admin roles require controlled onboarding approval or verified Admin/Super-Admin role grants logged to `audit_logs`.

| Role ID | Scope & Target Module | Step-Up MFA Required | Summary Responsibility |
| :--- | :--- | :--- | :--- |
| `GUEST` | Unauthenticated (Module A public) | No | Browse active Gangasagar regions, public serviceability check, active restaurants, menus, public restaurant profiles (incl. FSSAI info & reviews). |
| `CUSTOMER` | Self-owned account (Module A) | No | Profile, saved addresses, consent, single-outlet cart, server quote, COD/order placement, cancellation, Delivery OTP view, reviews, reorder, complaints. |
| `RESTAURANT_OWNER` | Tenant restaurant/outlets (Module B) | No | Full management of owned restaurant, FSSAI/compliance docs, geolocation/hours, menu & prices, staff invites/roles, order workflow, commissions & settlements. |
| `RESTAURANT_MANAGER` | Assigned outlet(s) (Module B) | No | Outlet hours, availability, menu & stock updates, incoming order management (`accept/reject/prep/ready`) and outlet compliance view (no payout/staff role admin). |
| `KITCHEN_STAFF` | Assigned outlet(s) (Module B) | No | Live kitchen queue (`KDS`), accept/prepare/mark ready transitions and stock toggles; blocked from pricing, bank/payouts, and onboarding docs. |
| `DELIVERY_PARTNER` | Self-owned rider account (Module C) | No | Onboarding/KYC docs, region preference, shift online/offline toggle, job accept/decline, pickup, live tracking, Delivery OTP check, COD collection & cash handover. |
| `SUPPORT_AGENT` | Operational tickets (Module D) | Recommended / Policy-controlled | View customer order support state & resolve customer/restaurant/rider tickets and order disputes within SLA; cannot alter system config or commissions. |
| `OPS_ADMIN` | Marketplace ops (Module D) | **Mandatory (`mfaVerified: true`)** | Approve/suspend restaurants & riders, manage Gangasagar regions (`region_2`, `region_4`, `region_5`), manual dispatch, read audit logs; blocked from ledger overrides. |
| `FINANCE_ADMIN` | Ledger & COD finance (Module D) | **Mandatory (`mfaVerified: true`)** | Manage commissions, delivery/platform fees, approve refunds, verify rider cash handovers, reconcile COD (`CashLedger`), manage restaurant & rider settlements. |
| `SUPER_ADMIN` | Platform-wide (Module D) | **Mandatory (`mfaVerified: true`)** | Full administrative governance, role assignments, 2-person platform config approvals (`onlinePaymentEnabled`, regional rollout approvals), audit log oversight. |

### Roles Retired from Legacy Trust Model (Scheduled Removal in Phase 02)
- `INSPECTOR`, `INSPECTION_REVIEWER`, `TRUST_ADMIN` (along with permissions `inspection:create`, `inspection:assigned:read`, `inspection:submit`, `inspection:review`, `inspection:approve`, and `safety:score:publish`).

---

## 2. Permission Catalog & Matrix (Gangasagar Marketplace)

*(Extends existing permissions in `rbac.policy.ts` with Gangasagar region, commission, and COD cash-ledger permissions for Phase 02/05/11 implementation.)*

| Capability Domain | Permission Key | Granted Roles |
| :--- | :--- | :--- |
| **Profile & Consent** | `profile:own:read`, `profile:own:write` | All authenticated roles (`profile:own:write` on self-service customer, restaurant owner/manager, rider) |
| **Customer Addresses** | `address:own:manage` | `CUSTOMER` |
| **Customer Ordering** | `order:own:read`, `order:own:create` | `CUSTOMER` (`order:own:read` also on `SUPPORT_AGENT` for ticket context) |
| **Public & Region Read** | `region:read` | All roles + unauthenticated public (`GET /zones`, `POST /serviceability/check`) |
| **Restaurant Outlets** | `restaurant:outlet:read`, `restaurant:outlet:write`, `restaurant:compliance:read` | `RESTAURANT_OWNER`, `RESTAURANT_MANAGER` (`outlet:read` also `KITCHEN_STAFF`, `OPS_ADMIN`, `SUPER_ADMIN`; `outlet:write` also `OPS_ADMIN`, `SUPER_ADMIN`) |
| **Menu & Catalog** | `restaurant:menu:manage` | `RESTAURANT_OWNER`, `RESTAURANT_MANAGER` |
| **Outlet Orders** | `restaurant:order:manage` | `RESTAURANT_OWNER`, `RESTAURANT_MANAGER`, `KITCHEN_STAFF` |
| **Tenant Staff** | `rbac:membership:manage` | `RESTAURANT_OWNER`, `SUPER_ADMIN` |
| **Rider Delivery & COD** | `delivery:job:read`, `delivery:job:update`, `delivery:cod:collect`, `delivery:earnings:own:read` | `DELIVERY_PARTNER` (`delivery:job:update` / manual dispatch also `OPS_ADMIN`, `SUPER_ADMIN`) |
| **Support & Disputes** | `support:ticket:read`, `support:ticket:resolve` | `SUPPORT_AGENT`, `OPS_ADMIN` (`read`), `SUPER_ADMIN` |
| **Operations & Regions** | `ops:outlet:manage`, `region:manage` | `OPS_ADMIN`, `SUPER_ADMIN` |
| **COD & Finance** | `finance:settlement:read`, `finance:refund:approve`, `finance:cod:reconcile`, `finance:cash_handover:verify`, `commission:manage` | `FINANCE_ADMIN`, `SUPER_ADMIN` |
| **Admin Governance** | `rbac:role:assign`, `audit:log:read`, `payment:config:manage`, `system:admin:override` | `SUPER_ADMIN` (`audit:log:read` also `OPS_ADMIN`, `FINANCE_ADMIN`) |

---

## 3. Resource-Level Ownership, Tenant Scoping & Security Invariants

1. **Multi-Layer Enforcement:** Every UI route (`/restaurant-panel/*`, `/delivery/*`, `/admin/*`, `/orders/*`, `/profile`, `/addresses`) enforces client route guards **and** every backend endpoint enforces `requireAuth` -> `createRequirePermissionMiddleware` -> service-level resource/tenant ownership verification. URL tampering (`X-Bhojora-Active-Role` or path parameters) must fail closed with `403 FORBIDDEN`.
2. **Customer Resource Isolation:** Customers resolve solely via `auth.userId` (`sub`). Cross-customer access to carts, quotes, orders, Delivery OTPs, addresses, or complaints is strictly blocked (`403 FORBIDDEN`) and logged.
3. **Restaurant Multi-Tenant Scoping:** Partner requests validate an **`ACTIVE` membership** in `restaurant_staff` matching both `restaurantId` and `outletId`. `KITCHEN_STAFF` cannot edit menu prices or payouts; partners cannot read other restaurants' orders or documents.
4. **Rider Task & COD Isolation:** Delivery partners can only read/act on assignments where `offeredToPartnerId` or `partnerId` matches their authenticated rider record, cannot inspect other riders' earnings/cash ledgers, and can mark COD `COLLECTED` **only** alongside verified Delivery OTP handover.
5. **Separation of Duties & Privileged Step-Up MFA:**
   - `OPS_ADMIN`, `FINANCE_ADMIN`, and `SUPER_ADMIN` require an active MFA-verified session (`mfaVerified: true`) for all protected operations.
   - `OPS_ADMIN` cannot alter COD cash ledger balances, reconcile settlements, or approve refunds.
   - `FINANCE_ADMIN` cannot activate/deactivate Gangasagar regions or suspend restaurants directly.
   - Every privileged approval, suspension, manual dispatch, financial override, and role assignment records an immutable entry in `audit_logs` with `actorId`, `actorRole`, `reason` (`>= 8` chars), `requestId`, and timestamp.
