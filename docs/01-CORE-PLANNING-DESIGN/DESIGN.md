# BHOJORA — Design System & UI Specification (Gangasagar Marketplace)

> **Visual Source of Truth:** Canonical summary lives in root [DESIGN.md](../../DESIGN.md). This document specifies detailed semantic tokens, typography, component anatomy, accessibility rules, and breakpoints for all 4 active modules: **Customer (`customer-web`)**, **Restaurant (`restaurant-web`)**, **Delivery Partner (`delivery-mobile`)**, and **Admin (`admin-web`)**.

---

## 1. Design Concept & Philosophy

- **Brand Archetype:** *Coastal Bengal warmth + disciplined dispatch utility.*
- **Mood & Personality:** Welcoming, appetizing, clear, reliable, fast on mobile networks.
- **Original Identity:** Rooted in Terracotta (`#8D352A`), Warm Cream (`#F7F1E6`), Forest Green (`#344B3E`), and Saffron Gold (`#E4A746`) — original Bhojora branding distinct from Zomato/Swiggy.
- **Theme Policy:**
  - **Light theme (default)** across Customer, Restaurant, and Admin for coastal daylight legibility and food photography warmth.
  - **Optional dark theme (night-shift rider mode only)** in `delivery-mobile`, anchored to warm obsidian neutrals (`oklch(14% 0.015 40)`) instead of unrelated blue-slate hues.
- **Anti-Slop Rules:**
  - No default system Inter; use `'Plus Jakarta Sans'` paired with `'Noto Sans Bengali'`.
  - No pure `#000000` or `#FFFFFF` surfaces/text; neutrals stay warmed toward terracotta hue (~`25–55°`).
  - No generic purple/indigo gradients, uncalibrated glassmorphism, or Russian-doll nested cards.
  - **Non-Negotiable Accessibility Rule:** Order, payment, dietary, and compliance statuses must **never rely on color alone** — every status requires an icon + explicit text label.

---

## 2. Color Palette & Semantic Tokens

### 2.1 Brand Core Palette

| Token | OKLCH | Hex Reference | Semantic Role |
| :--- | :--- | :--- | :--- |
| `--bhojora-primary` | `oklch(43% 0.125 28)` | `#8D352A` | Primary CTA, active nav, brand anchor |
| `--bhojora-primary-dark` | `oklch(35% 0.110 28)` | `#6D271E` | Hover / active primary state |
| `--bhojora-primary-soft` | `oklch(96% 0.018 25)` | `#FBEFEF` | Active pill / subtle highlight fill |
| `--bhojora-canvas` | `oklch(96% 0.015 80)` | `#F7F1E6` | Warm parchment background canvas |
| `--bhojora-surface` | `oklch(99% 0.008 80)` | `#FFFCF8` | Elevated card, dialog & sheet surface |
| `--bhojora-surface-alt` | `oklch(93% 0.018 78)` | `#EFE8DC` | Secondary panels, input strips |
| `--bhojora-success` | `oklch(40% 0.045 155)` | `#344B3E` | Open, delivered, COD collected, FSSAI valid |
| `--bhojora-success-soft` | `oklch(95% 0.015 150)` | `#EDF3EF` | Success badge fill |
| `--bhojora-success-ink` | `oklch(28% 0.038 155)` | `#1E3025` | High-contrast success badge text |
| `--bhojora-accent` | `oklch(75% 0.135 78)` | `#E4A746` | Star ratings, COD badge accents |
| `--bhojora-accent-soft` | `oklch(96% 0.025 82)` | `#FCF5E8` | Promo / informational callout fill |

### 2.2 Tinted Neutrals (Warm Anchor)

| Token | Hex Reference | Semantic Role | Contrast on `#F7F1E6` |
| :--- | :--- | :--- | :--- |
| `--neutral-950` | `#171412` | Headings, totals, hero titles | **15.8:1 (AAA)** |
| `--neutral-800` | `#3A3430` | Body text, menu rows, table cells | **10.2:1 (AAA)** |
| `--neutral-600` | `#635B55` | Secondary labels, timestamps, meta | **5.4:1 (AA)** |
| `--neutral-400` | `#9E938B` | Disabled controls, inactive icons | *Non-text UI only* |
| `--neutral-200` | `#DDD5CD` | 1px borders, card dividers, outlines | *UI stroke* |
| `--neutral-100` | `#F2ECE4` | Input fill, subtle row striping | *Surface fill* |

### 2.3 Marketplace Order, COD & Compliance Status Tokens

| Status Group | Key States | Background | Border | Text | Icon Required |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Positive / Done** | `OPEN`, `DELIVERED`, `COLLECTED`, `FSSAI_VALID` | `#EDF3EF` | `#344B3E` | `#1E3025` | Check / Bag-Check |
| **In Progress / Action** | `PENDING`, `PREPARING`, `OUT_FOR_DELIVERY`, `COD_PENDING` | `#FCF5E8` | `#C68B2C` | `#663C00` | Clock / Bike / Cash |
| **Danger / Blocked** | `REJECTED`, `CANCELLED`, `FAILED`, `DISPUTED`, `SUSPENDED` | `#FBEFEF` | `#C8322B` | `#5F2120` | Alert / Ban |
| **Neutral / Inactive** | `CLOSED`, `OFFLINE`, `INACTIVE_REGION` | `#F2ECE4` | `#78716C` | `#44403C` | Pause / Map-Off |

---

## 3. Typography Scale & Font Hierarchy

- **Headings, Display & Buttons:** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (weights `600–800`).
- **Body & Tables:** `'Plus Jakarta Sans', 'Noto Sans Bengali', system-ui, sans-serif` (weights `400–600`).
- **Bengali (`bn-IN`):** `'Noto Sans Bengali', 'Plus Jakarta Sans', sans-serif`.
- **Numbers / Currency / OTP:** `font-variant-numeric: tabular-nums`.
- *(Note: `client/shared/tokens/typography.json` migration to align with this stack is scheduled in `CP-03.03`.)*

| Scale Step | Font Size | Line Height | Weight | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `display-2xl` | `48px` | `56px` | `800` | Desktop hero headline (≤ 2 lines) |
| `display-xl` | `36px` | `44px` | `700` | Section titles, major page headings |
| `heading-lg` | `28px` | `36px` | `700` | Restaurant name, key dashboard stat |
| `heading-md` | `22px` | `28px` | `600` | Menu categories, panel headers |
| `heading-sm` | `18px` | `24px` | `600` | Dish titles, card titles |
| `body-lg` | `16px` | `24px` | `400 / 500` | Lead copy, checkout summary |
| `body-md` | `14px` | `20px` | `400 / 500` | Descriptions, form inputs, table rows |
| `body-sm` | `12px` | `16px` | `500` | Fees, ETAs, timestamps, tags |
| `caption` | `11px` | `14px` | `600` | Legal disclaimers, FSSAI number |

---

## 4. Spacing, Radii & Elevation

- **4px Base Grid:** `4, 8, 12, 16, 20, 24, 32, 40, 48, 64px`.
- **Radii:** `sm: 4px`, `md: 8px`, `lg: 12px`, `xl: 16px`, `full: 9999px`.
- **Elevation:** Prefer `1px solid var(--neutral-200)` borders + subtle directional shadows (`0 1px 2px rgba(23,20,18,0.05)` resting, `0 4px 12px rgba(23,20,18,0.08)` elevated, `0 20px 25px rgba(23,20,18,0.12)` modal).

---

## 5. Core Marketplace Component Standards

- **Primary Button:** Background `#8D352A`, text `#FFFCF8`, min height `48px` on mobile, `8px` radius, `2px` focus-visible outline (`offset: 2px`).
- **Dietary Badges (Indian Statutory):** `PURE_VEG` (`#0E8345` square + dot), `NON_VEG` (`#9E3B2E` square + triangle), `EGG` (`#D97706` square + dot).
- **Restaurant Card:** `16px` radius, `16:9` photo with lazy loading, name, cuisine tags, open/closed pill, distance/ETA, starting price (`₹`), FSSAI caption inside profile view. *(No Trust Score / QR overlay.)*
- **Order & COD Pill:** Always displays icon + status label + payable amount (e.g., `💵 COD • ₹285 to collect`).

---

## 6. Accessibility & Responsive Standards (WCAG 2.2 AA)

- Body contrast ≥ `4.5:1`; primary button contrast ≥ `5.1:1`; success badge ≥ `8.7:1`.
- Mobile touch targets ≥ `44×44px` (`48px` primary CTAs).
- Zero horizontal scroll down to `320px`.
- Reserve 15–20% padding headroom for Bengali (`bn-IN`) labels.
- Breakpoints: `xs: 375px`, `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, `2xl: 1536px`.
