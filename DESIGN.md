# DESIGN.md — Bhojora Gangasagar Food Delivery Platform

> **Immutable Visual Source of Truth** for all four active Bhojora modules (`customer-web`, `restaurant-web`, `delivery-mobile`, `admin-web`). Detailed component/screen specs live in [docs/01-CORE-PLANNING-DESIGN/DESIGN.md](docs/01-CORE-PLANNING-DESIGN/DESIGN.md).

## 1. Visual Identity & Design Read

- **Concept:** Coastal Bengal warmth paired with calm, high-legibility dispatch utility — warm unbleached cream canvases, terracotta spice action anchors, forest-green confirmation states, and saffron highlight accents engineered for outdoor daylight legibility in Gangasagar.
- **Original Branding:** Bhojora owns its terracotta/cream/saffron/forest-green palette; do not mimic Zomato/Swiggy red-only or orange-only templates.
- **Theme Justification:**
  - **Light Theme (Default across Customer, Restaurant, Admin):** Bright coastal daylight readability and appetizing food photography.
  - **Dark Theme (Optional Rider Night-Shift Mode only):** Low-glare OLED ergonomics for evening/night deliveries in `delivery-mobile`, using the same terracotta/saffron/green hue anchors on warm obsidian neutrals (not cold blue-slate).

## 2. Canonical Color Palette (OKLCH-Tinted, No Pure `#000000` / `#FFFFFF`)

| Semantic Token           | Value (OKLCH / Hex Ref)            | Role                                  |
| :----------------------- | :--------------------------------- | :------------------------------------ |
| `--bhojora-canvas`       | `oklch(96% 0.015 80)` (`#F7F1E6`)  | Page background canvas                |
| `--bhojora-surface`      | `oklch(99% 0.008 80)` (`#FFFCF8`)  | Card, sheet & modal surface           |
| `--bhojora-surface-alt`  | `oklch(93% 0.018 78)` (`#EFE8DC`)  | Secondary panels, muted chips         |
| `--bhojora-border`       | `oklch(87% 0.015 65)` (`#DDD5CD`)  | 1px hairline borders & dividers       |
| `--bhojora-ink-950`      | `oklch(18% 0.010 55)` (`#171412`)  | Headings, totals, primary values      |
| `--bhojora-ink-800`      | `oklch(32% 0.012 55)` (`#3A3430`)  | Body copy, menu items, table cells    |
| `--bhojora-ink-600`      | `oklch(47% 0.014 55)` (`#635B55`)  | Secondary labels, timestamps, meta    |
| `--bhojora-ink-400`      | `oklch(66% 0.015 55)` (`#9E938B`)  | Disabled states & non-text icons      |
| `--bhojora-primary`      | `oklch(43% 0.125 28)` (`#8D352A`)  | Primary CTA, active nav, brand accent |
| `--bhojora-primary-dark` | `oklch(35% 0.110 28)` (`#6D271E`)  | Hover / pressed primary state         |
| `--bhojora-primary-soft` | `oklch(96% 0.018 25)` (`#FBEFEF`)  | Subtle brand tint / active pill fill  |
| `--bhojora-success`      | `oklch(40% 0.045 155)` (`#344B3E`) | Open/confirmed/delivered/FSSAI valid  |
| `--bhojora-success-soft` | `oklch(95% 0.015 150)` (`#EDF3EF`) | Success badge background              |
| `--bhojora-success-ink`  | `oklch(28% 0.038 155)` (`#1E3025`) | High-contrast success badge text      |
| `--bhojora-accent`       | `oklch(75% 0.135 78)` (`#E4A746`)  | Ratings, COD highlights, notices      |
| `--bhojora-accent-soft`  | `oklch(96% 0.025 82)` (`#FCF5E8`)  | Promo / COD callout tint              |
| `--bhojora-danger`       | `oklch(51% 0.180 25)` (`#C8322B`)  | Errors, cancelled, rejected, offline  |

## 3. Typography Contract

- **Primary UI & Headings:** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (avoids generic default Inter).
- **Bengali (`bn-IN`) Localization:** `'Noto Sans Bengali', 'Plus Jakarta Sans', sans-serif`.
- **Numeric / OTP / INR Tabular Data:** `font-variant-numeric: tabular-nums` for prices (`₹`), quantities, ETAs, and 4-digit delivery OTPs.
- **Hierarchy:** Keep hero headlines ≤ 2 lines; minimum `14px` body copy; WCAG AA ≥ 4.5:1 contrast.

## 4. Layout, Spacing, Radii & Elevation

- **Spacing Grid:** `4px` base (`4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64px`).
- **Radii:** `4px` (dietary tags), `8px` (buttons/inputs), `12px` (dish cards/dialogs), `16px` (restaurant cards/panels), `9999px` (pills).
- **Borders over Heavy Shadows:** Crisp `1px solid var(--bhojora-border)` dividers + subtle directional elevation (`0 1px 2px rgba(23,20,18,0.05)`); avoid nested card-in-card clutter.
- **Touch Targets:** Minimum `44×44px` (`48px` primary mobile CTAs) and no horizontal scroll down to `320px`.

## 5. Non-Negotiable Visual Rules

1. **Never rely on color alone:** Order states, COD payment status (`PENDING` / `COLLECTED` / `REFUNDED` / `DISPUTED`), dietary badges (`Pure Veg` / `Non-Veg` / `Egg`), and FSSAI compliance states always pair an explicit icon + clear text label.
2. **No retired Trust/Lab visuals:** Do not render Trust Scores, Trust Cards, QR hygiene badges, or laboratory inspection widgets anywhere.
3. **Bilingual fit:** Allow 15–20% horizontal padding headroom for Bengali (`bn-IN`) labels.
