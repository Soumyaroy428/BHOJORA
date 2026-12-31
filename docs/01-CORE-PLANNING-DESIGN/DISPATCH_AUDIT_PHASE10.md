# Phase 10 — Gangasagar Dispatch Integration Audit & Plan

**Checkpoint:** `CP-10.01`  
**Date:** 2026-12-30  
**Scope:** Read-only audit of `server/src/modules/delivery/` to identify blockers preventing real Gangasagar delivery partners from going online, streaming GPS coordinates, and receiving Phase 1 dispatch offers.

---

## 1. Critical Blockers Found in `server/src/modules/delivery/delivery.service.ts`

| Line | Issue | Impact on Gangasagar |
| ---: | :--- | :--- |
| `511` | `requireKolkataBounds: true` in `updateAvailability()` | Rejects riders sending Gangasagar coordinates (`21.67–21.78 N, 88.07–88.11 E`) when going `ONLINE`. |
| `1159` | Hardcoded `"Coordinates [lng, lat] are outside Kolkata service boundaries"` in GPS tracking update | Blocks live location updates from riders inside Krishnanagar, Rudranagar Bazar, and Kalibazar. |
| `53`, `65` | `preferredZones` validated strictly against `KOLKATA_ZONE_IDS` | Prevents storing explicit Phase 1 region IDs until legacy compat is bridged. |
| `212` | `city: 'Kolkata'` hardcoded in `createApplication()` | Preserved in wire DTO for legacy checkpoint suites (`CP-18`–`CP-20`). |

---

## 2. Reusable Phase 04 Helpers Ready to Integrate (Zero Duplication)

Already implemented and tested in `server/src/modules/geolocation/gangasagar-geo.service.ts`:
- `associateRiderWithRegion()`
- `isRiderEligibleForRegion()`
- `selectNearestEligibleRider()`

---

## 3. Sequential Execution Plan (`CP-10.02`–`CP-10.04`)

1. **`CP-10.02`** — Allow **Gangasagar Phase 1 bounds** (`21.60–21.85 N, 88.00–88.20 E`) alongside legacy Kolkata test bounds in `delivery.service.ts` (`updateAvailability()` & `updateLocation()`), preserving `100%` of existing `CP-18`–`CP-20` checkpoint tests, and add `server/tests/verify-gangasagar-dispatch.test.js` (50th suite) verifying Gangasagar riders can go `ONLINE`, stream GPS inside Regions 2/4/5, and reject out-of-area coords (Bay of Bengal).
2. **`CP-10.03`** — Wire region-aware rider selection helper (`selectNearestEligibleRider`) into `dispatchInternal` where Gangasagar coordinates are present.
3. **`CP-10.04`** — Phase 10 Gate (`6/6` workspace `typecheck` & builds, `50/50` backend suites, `security:secrets`).
