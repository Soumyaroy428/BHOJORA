# BHOJORA — Phase 14 Audit: Search, SEO, Accessibility & PWA Readiness

**Checkpoint:** `CP-14.01` (Read-only audit)  
**Date:** 2026-12-31  
**Scope:** `index.html`, `public/`, error boundaries, robots/sitemap, web app manifest, and accessibility metadata across all 4 web SPAs (`customer-web`, `restaurant-web`, `admin-web`, `delivery-mobile`).

## 1. Current State & Findings

| App | Current `<title>` | Legacy / Issue Found | `public/` Assets |
| :--- | :--- | :--- | :--- |
| `customer-web` | `BHOJORA — Food You Love. Trust You Deserve.` | Legacy Trust slogan & `"Kolkata's first food delivery and trust transparency platform"`; missing Open Graph, canonical URL, `theme-color`, JSON-LD `Organization`/`FoodService`, `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, and React ErrorBoundary | `logo.png`, `offline.html` |
| `restaurant-web` | `BHOJORA Partner Portal — Kitchen Readiness & Outlet Console` | Missing `<meta name="description">`, `robots noindex, nofollow`, and `theme-color` | `logo.png` |
| `admin-web` | `BHOJORA Control — Trust Governance & Operations Admin` | Legacy `"Trust Governance"` title; missing `robots noindex, nofollow` (internal CMS should not be indexed!) and `theme-color` | `logo.png` |
| `delivery-mobile` | `Bhojora Fleet — Delivery Partner Portal & Dispatch Console` | Legacy `"Kolkata's transparent food delivery courier portal. 100% tip pass-through, bounded 5.5–6.0 km corridors"`, dark `#121820` `theme-color`, `user-scalable=no` (WCAG zoom violation!), missing `robots noindex, nofollow` and `manifest.webmanifest` | *(none)* |

### Additional Cross-App Findings
- **Zero `robots.txt`** and **zero `sitemap.xml`** anywhere in `client/`.
- **Zero `manifest.webmanifest`** across all 4 web apps (only `offline.html` exists in `customer-web/public/`).
- **Zero React `ErrorBoundary`** (`componentDidCatch`) components in any of the 4 SPAs.
- `client/customer-web/public/offline.html` also uses `user-scalable=no` (should allow pinch-to-zoom for accessibility).

## 2. Execution Plan (`CP-14.02`–`CP-14.04`)

- **`CP-14.02` (SEO, Metadata & Indexing Security):**
  - Update all 4 `index.html` files to Gangasagar Phase 1 copy with `DESIGN.md` `theme-color` (`#8D352A`).
  - Remove `user-scalable=no` / `maximum-scale=1.0` from `delivery-mobile/index.html` and `customer-web/public/offline.html` for WCAG accessibility.
  - Add Open Graph, canonical `<link>`, and valid Schema.org `Organization` / `FoodDeliveryService` JSON-LD (no invented ratings or trust scores) to `customer-web/index.html`.
  - Add `robots.txt` and `sitemap.xml` to `customer-web/public/`, plus `noindex, nofollow` meta tags & restrictive `robots.txt` for `restaurant-web`, `admin-web`, and `delivery-mobile`.
- **`CP-14.03` (PWA Manifests & Shared Error Boundary):**
  - Add `manifest.webmanifest` for `customer-web` (`Bhojora Gangasagar`) and `delivery-mobile` (`Bhojora Rider`), linked from their respective `index.html`.
  - Create a lightweight reusable `AppErrorBoundary` component in `client/shared/ui/` (or wrap the 4 `main.tsx` entrypoints) with reload fallback and accessible `role="alert"`.
- **`CP-14.04` (Phase 14 Gate):**
  - Run `6/6` workspace `typecheck`, `6/6` workspace builds, standalone `customer-mobile` `tsc`, **53/53** backend suites, `security:secrets`, and residual `Kolkata`/`Trust Governance` HTML scan.

## 3. Non-Goals / Honest Constraints
- No fake SEO reviews, fake ratings, or unverified compliance claims inside JSON-LD.
- Do not hardcode a fake production domain in `sitemap.xml` or `canonical` without noting it clearly (use existing configured domain or `https://bhojora.in` placeholder documented for Phase 17 DNS confirmation).
- Offline service-worker caching (`sw.js`) for authenticated API responses is **intentionally excluded** to avoid stale COD/order balances or caching tokens.
