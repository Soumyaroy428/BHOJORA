# BHOJORA — Phase 13 Audit: Notification System (`server/src/modules/notifications/`)

**Checkpoint:** `CP-13.01` (Read-only audit)  
**Date:** 2026-12-31  
**Scope:** `server/src/modules/notifications/` (5 files) and transactional event callers across `orders`, `delivery`, and `finance`.

## 1. Existing Module Inventory

| File | Size | Capabilities |
| :--- | :--- | :--- |
| `notifications.types.ts` | 12.4 KB | Multilingual templates (`en-IN`, `bn-IN`): `ORDER_CONFIRMED`, `ORDER_DISPATCHED`, `DELIVERY_OTP`, `ORDER_DELIVERED`, `ORDER_CANCELLED`; PII sanitizer (cards, CVV, JWT, passwords, Aadhaar, bank accounts) |
| `notifications.service.ts` | 10.6 KB | `dispatch()` with channel-level `idempotencyKey` deduplication, consent/opt-out checks, retry logic, read/unread & logs |
| `notifications.store.ts` | 13.3 KB | `InMemoryNotificationStore` & `MongooseNotificationStore` |
| `notifications.adapters.ts` | 3.7 KB | `InMemorySmsAdapter`, `InMemoryEmailAdapter`, `InMemoryPushAdapter` (test/dev sandbox only) |
| `notifications.routes.ts` | 5.6 KB | 8 HTTP routes (dispatch, user list, mark-read, preferences, opt-out, delivery logs, retry) |

## 2. Critical Audit Finding
- `notificationService` is created in `server/src/app.ts` and passed to `createNotificationRouter(...)`, **but has zero callers** in `orders.service.ts`, `delivery.service.ts`, or `finance.service.ts`.
- Transactional customer notifications (`ORDER_CONFIRMED`, `ORDER_DISPATCHED`, `ORDER_DELIVERED`, `ORDER_CANCELLED`) are never dispatched automatically during real order/delivery flows.

## 3. Execution Plan (`CP-13.02`–`CP-13.04`)

- **`CP-13.02`:** Wire optional `notificationService` into `OrderService` (`orders.service.ts` + `app.ts`) to emit idempotent `IN_APP` transactional notifications on:
  - `ORDER_CONFIRMED` (after COD order creation)
  - `ORDER_CANCELLED` (after order cancellation)
  - Strictly non-blocking best-effort (`try/catch`), so a notification failure never rolls back or fails a committed order state change.
- **`CP-13.03`:** Wire optional `notificationService` into `DeliveryService` (`delivery.service.ts` + `app.ts`) to emit idempotent `IN_APP` transactional notifications on:
  - `ORDER_DISPATCHED` (pickup confirmation)
  - `ORDER_DELIVERED` (delivery completion)
  - Add dedicated integration test suite `server/tests/verify-notification-triggers.test.js` (**53rd** suite) verifying automatic triggers, idempotency, and non-blocking failure handling.
- **`CP-13.04`:** Phase 13 Gate (`6/6` workspace `typecheck`, `6/6` workspace builds, standalone `customer-mobile` `tsc`, **53/53** backend suites, `security:secrets`).

## 4. Honest External Provider Status & Constraints
- Live SMS and WhatsApp gateways are **not configured** in this repository (`InMemorySmsAdapter` only). Do not fake external SMS/WhatsApp delivery receipts.
- Real telecom/WhatsApp provider integration belongs in Phase 17 (`CP-17.07` / `CP-17.09`) once production credentials and DLT templates are supplied.
- Never log plaintext OTPs or tokens inside notification metadata or error logs.
