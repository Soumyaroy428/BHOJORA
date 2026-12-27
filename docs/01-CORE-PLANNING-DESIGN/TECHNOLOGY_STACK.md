# BHOJORA — Existing Technology Stack Baseline

**Phase:** `PHASE 00` (`CP-00.02`, `CP-00.05`, `CP-00.12`)  
**Policy Rule:** Preserve existing verified core stack; do not introduce unapproved frameworks or providers.

---

## 1. Runtime & Language Tooling
- **Node.js:** `22.21.0` (`.nvmrc`, `.node-version`)
- **Package Manager:** `npm@11.12.1` (npm workspaces)
- **Language:** TypeScript `6.0.3` (`strict: true`, `noUncheckedIndexedAccess: true`, `target: ES2022`)
- **Formatting & Linting:** Prettier `3.9.10`, ESLint `10.14.0`, `typescript-eslint@8.72.2`

## 2. Frontend Stack (`client/*`)
- **UI Library:** React `19.3.1` + React DOM `19.3.1` (`@vitejs/plugin-react@6.3.0`)
- **Bundler:** Vite `8.3.8` (`base: './'`, `outDir: 'dist'`, `sourcemap: false`)
- **Mobile Packaging (`customer-web`):** Capacitor `8.6.2` (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/app@8.1.2`, `@capacitor/status-bar@8.0.4`)
- **Styling:** Vanilla CSS stylesheets (`app.css` / `styles.css`) mirroring shared JSON tokens (`colors.json`, `typography.json`, `spacing.json`)
- **Frontend Hosting:** Vercel static Vite builds (`client/customer-web`, `restaurant-web`, `admin-web`, `delivery-mobile`)
- **Note on Docs Drift:** Legacy design docs referenced Next.js / React Native Expo / Tailwind, none of which are installed in workspace dependencies.

## 3. Backend & Persistence Stack (`server/`)
- **Web Framework:** Express `5.3.0` (`node:http`)
- **Validation:** Zod `4.6.7`
- **Database & ODM:** MongoDB + Mongoose `9.12.1` (`mongoose.createConnection()`, explicit index management via `database/indexes.ts`)
- **Auth & Crypto:** Native Node `node:crypto` (Scrypt `N=16384, r=8, p=1`, HS256 JWT signing/rotation, HMAC-SHA256 webhook & quote signatures)
- **SMTP Transport:** Native `node:net` / `node:tls` client (`SmtpEmailOtpSenderAdapter`)
- **Backend Hosting:** Render (`render.yaml`, `node server/dist/index.js`, `/health`)

## 4. Automated Verification & CI Stack
- **Assertions:** Built-in Node.js `node:assert/strict`, `node:http`, `fetch`, and `node --experimental-strip-types`
- **Pipeline (`.github/workflows/ci.yml`):** `format:check` -> `lint` -> `typecheck` -> `build` -> `security:secrets` -> `npm test` -> `npm audit --audit-level=high`
