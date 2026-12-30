# Phase 07 — Restaurant Partner Portal (`client/restaurant-web`) Audit & Plan

**Checkpoint:** `CP-07.01`  
**Date:** 2026-12-30  
**Surface Selected:** Option A — Upgrade existing `client/restaurant-web` (React 19 + Vite 8 + TypeScript 6, already live on Vercel) into the Gangasagar Restaurant Partner PWA. No duplicate `client/restaurant-mobile/` scaffold is created in Phase 07.

---

## 1. Existing Live Backend APIs Reused (Zero Duplication)

- **Onboarding:**
  - `GET /api/v1/restaurant/applications`
  - `POST /api/v1/restaurant/applications`
  - `PATCH /api/v1/restaurant/applications/:applicationId`
  - `POST /api/v1/restaurant/applications/:applicationId/documents/upload-url`
  - `POST /api/v1/restaurant/applications/:applicationId/documents`
  - `POST /api/v1/restaurant/applications/:applicationId/submit`
  - `GET /api/v1/restaurant/documents/:documentId/access`
- **Outlets & Hours:**
  - `GET /api/v1/restaurant/outlets`
  - `POST /api/v1/restaurant/outlets`
  - `PATCH /api/v1/restaurant/outlets/:outletId`
  - `PUT /api/v1/restaurant/outlets/:outletId/hours`
- **Menu Catalog & Availability:**
  - `GET /api/v1/restaurant/outlets/:outletId/menu`
  - `POST /api/v1/restaurant/menu/categories`
  - `PATCH /api/v1/restaurant/menu/categories/:categoryId`
  - `POST /api/v1/restaurant/menu/items`
  - `PATCH /api/v1/restaurant/menu/items/:itemId`
  - `PATCH /api/v1/restaurant/menu/items/:itemId/availability`
- **Geolocation (Phase 04 / CP-06.06):**
  - `GET /api/v1/geolocation/regions` (active Phase 1: `region_2_krishnanagar`, `region_4_kalibazar`, `region_5_rudranagar_bazar`)
  - `GET /api/v1/restaurants/:restaurantId/availability?lat=&lng=`

---

## 2. Legacy Audit Summary (`67` Hits Found)

| File | Hits | Legacy Items to Remove / Replace |
| :--- | ---: | :--- |
| `client/restaurant-web/src/App.tsx` | `23` | Hardcoded Kolkata outlets (`Arsalan`, `Balaram Mullick`, `Salt Lake`), legacy `dailyEvidenceSubmitted` hygiene-evidence badge, Kolkata branding/address/phone copy |
| `client/restaurant-web/src/components/KitchenOrderDashboardPanel.tsx` | `11` | `outlet_arsalan_pc` preset keys, Salt Lake delivery zone labels, Kolkata Roll/Biryani sample orders |
| `client/restaurant-web/src/components/MenuCatalogPanel.tsx` | `1` | Example placeholder referencing Kolkata Royal Biryani |
| `client/restaurant-web/src/components/OutletZonesPanel.tsx` | `19` | Kolkata bounds validation (`88.10–88.70`, `22.30–22.85`), Salt Lake pin preset, "Add Kolkata Branch" labels (**preserve server `zoneId` API payload compatibility until backend migrates away from `KOLKATA_ZONE_IDS`**) |
| `client/restaurant-web/src/components/RestaurantOnboardingPanel.tsx` | `13` | `city: 'Kolkata'`, Kolkata landmark/PIN/zone copy (update labels to Gangasagar; keep API `zoneId` enum contract compatible) |

> **Important Contract Note:** `server/src/modules/outlet/` and `server/src/modules/restaurant/` still validate `zoneId` against `KOLKATA_ZONE_IDS` for legacy checkpoint suites (`CP-08`–`CP-20`). Phase 07 updates all UI copy, sample records, and Gangasagar pin presets **without breaking existing backend schemas**. `Asia/Kolkata` remains the valid IANA timezone for IST across West Bengal.

---

## 3. Sequential Execution Plan (`CP-07.02`–`CP-07.06`)

1. **`CP-07.02`** — Transform `client/restaurant-web/src/App.tsx` (Gangasagar Phase 1 sample outlets, remove `dailyEvidenceSubmitted` hygiene-evidence badge, Gangasagar branding/copy).
2. **`CP-07.03`** — Transform `KitchenOrderDashboardPanel.tsx` (Gangasagar Phase 1 region IDs/localities, COD-primary sample order labels).
3. **`CP-07.04`** — Transform `MenuCatalogPanel.tsx` & `OutletZonesPanel.tsx` (Gangasagar coastal pin presets for Krishnanagar/Rudranagar Bazar/Kalibazar, accurate Gangasagar bounds `88.00–88.20 E`, `21.60–21.85 N`, keeping backend `zoneId` compatibility).
4. **`CP-07.05`** — Transform `RestaurantOnboardingPanel.tsx` (Gangasagar city, `743373` PIN example, Phase 1 region hints).
5. **`CP-07.06`** — Phase 07 Gate (Prettier, ESLint, 6-workspace `typecheck`, 5 builds, `48/48` backend tests, `security:secrets`).
