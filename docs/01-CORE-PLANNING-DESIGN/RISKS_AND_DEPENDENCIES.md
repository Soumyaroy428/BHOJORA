# BHOJORA — Phase 00 Risks & Dependencies Register

**Phase:** `PHASE 00` (`CP-00.19`, `CP-00.20`)

---

## 1. External & Owner Dependencies
1. **Gangasagar Geographic JSON (Part 4.1 — Critical Blocker for Phase 04):** Not yet present in the repository (`*gangasagar*` scan returned 0 files). Must be supplied/validated before importing Regions 2, 4, and 5 (`8`-point polygons, centers, radii, alternate Kalibazar reference).
2. **Third-Party Production Credentials (Phase 05, 07, 13, 17):**
   - Mobile SMS OTP provider (Customer & Rider auth).
   - Object storage bucket (`S3_BUCKET_PRIVATE` / GCS) for restaurant FSSAI documents, rider KYC docs, and food photography.
   - Routing/Geocoding API key (`GOOGLE_MAPS_API_KEY`) & WhatsApp/Push credentials when enabled.
   - Production MongoDB URI + Redis URI + `VITE_API_BASE` per Vercel project.
3. **Owner Approval Gates:** Mandatory stop-and-approve review after every checkpoint and phase (Part 10 & 11), plus explicit sign-off before any destructive database operation.

## 2. Technical & Migration Risks
| Risk | Impact | Mitigation Strategy |
| :--- | :--- | :--- |
| **Kolkata Coordinate Bounds Rejection** | `KOLKATA_SERVICE_BOUNDS` (`minLat 22.3, minLng 88.1`) rejects Gangasagar (`21.67–21.77° N, 88.07–88.10° E`). | Replace static Kolkata bounds with dynamic `DeliveryRegion` center/radius/polygon validation in Phase 04. |
| **Legacy Trust Removal Breakage** | Deleting `inspector`, `inspection`, `safety`, `pilot`, `expansion`, or `inspector-mobile` prematurely breaks `cart`, `pricing`, `orders`, `discovery`, `support`, `rbac`, `verify-repo-structure.test.js`, and 38 checkpoint suites. | Execute Phase 02 in strict sequence: decouple core commerce & RBAC first, update tests/contracts, then remove obsolete modules cleanly. |
| **Zero Real MongoDB Coverage in `npm test`** | All `44` server test scripts use `InMemory*Store`, hiding `mongoose.model()` connection bugs until runtime. | Add integration tests executing real `Mongoose*Store` CRUD and `2dsphere` queries in Phases 04–15. |
| **Vercel Multi-App SPA Routing & `delivery-mobile` Build Errors** | `vercel.json` lacks SPA fallback rewrites (`/* -> /index.html`); `admin-web` & `delivery-mobile` collide on port `5175`; `delivery-mobile` currently errors on Vercel builds. | Standardize Vite ports, repair `delivery-mobile` build config, and add SPA rewrites in Phase 03/17. |
| **Destructive DB Data Loss** | Altering or dropping existing collections could lose legacy audit or account records. | Perform strictly additive migrations (`Phase 06–11`); archive rather than drop legacy collections unless explicitly authorized. |
