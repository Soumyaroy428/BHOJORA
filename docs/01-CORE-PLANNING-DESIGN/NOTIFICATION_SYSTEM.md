# BHOJORA — Notification Architecture

**Checkpoint:** `CP-01.18` — Define notification architecture  
**Scope:** Multi-Channel Notification Pipeline, Bilingual (`en-IN` / `bn-IN`) Templates, Retry/DLQ & Privacy Guardrails across Gangasagar Modules A–D  
**Related Specs:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [ORDER_WORKFLOW.md](./ORDER_WORKFLOW.md) · [COD_AND_FINANCE.md](./COD_AND_FINANCE.md) · [API.md](./API.md)

---

## 1. Architecture & Pipeline Overview

Bhojora dispatches transactional and operational alerts via an asynchronous outbox-backed `NotificationService` connected to channel adapters (`InApp`, `Push`, `SMS`, `Email`, and optional `WhatsApp` when configured).

```text
Domain Event (Outbox) -> Audience & Role Filter -> Preference Check -> PII Sanitizer -> Template Render (en-IN / bn-IN) -> Idempotent Adapter Dispatch -> Exponential Backoff Retry -> DLQ / Admin Alert
```

### Key Codebase Foundations (`notifications.types.ts`, `notifications.adapters.ts`)
- **`NotificationRecord`:** Persists `notificationId`, `userId`, `channel`, `category`, `templateKey`, `status`, `attemptCount`, `maxAttempts`, `providerMessageId`, `failureReason`, and `idempotencyKey`.
- **`NotificationPreferencesRecord`:** Stores user toggles (`inAppEnabled`, `smsEnabled`, `pushEnabled`, `emailEnabled`, `promotionalOptOut`) and locale (`'en-IN' | 'bn-IN'`).
- **Adapters:** Existing `SmsAdapter`, `EmailAdapter`, and `PushAdapter` interfaces (plus `InMemory*` adapters strictly scoped to local/test verification); Phase 13 adds an optional `WhatsAppAdapter` gated behind explicit production configuration.

---

## 2. Event-to-Module Matrix (Modules A–D)

### 2.1 Customer Application (`Module A`)
| Template / Event | Urgency | Channels | Gangasagar COD Behavior & Rule |
| :--- | :--- | :--- | :--- |
| `ORDER_CONFIRMED` / `ORDER_ACCEPTED` | High | `IN_APP`, `PUSH`, fallback `SMS` | Sent when restaurant accepts (`prepTimeMinutes`); confirms COD payable amount |
| `ORDER_REJECTED` | Critical | `IN_APP`, `PUSH`, `SMS` | States structured reason; confirms **₹0** COD liability |
| `ORDER_PREPARING` / `ORDER_DISPATCHED` | Standard | `IN_APP`, `PUSH` | Real-time kitchen prep & rider-en-route updates |
| `DELIVERY_OTP` | Critical | `IN_APP` (active order UI), `SMS` | Delivered **strictly to owning `customerId`** upon `OUT_FOR_DELIVERY` |
| `ORDER_DELIVERED` | Standard | `IN_APP`, `PUSH` | Confirms delivery completion, COD amount collected receipt & review prompt |
| `ORDER_CANCELLED` / `REFUND_CREDITED` | High | `IN_APP`, `SMS`, `EMAIL` | Pre-collection COD cancel clarifies ₹0 charged; post-delivery approved refund states INR credit & ref |

### 2.2 Restaurant Application (`Module B`)
| Template / Event | Urgency | Channels | Operational Rule |
| :--- | :--- | :--- | :--- |
| `NEW_INCOMING_ORDER` | Critical | `IN_APP` (audible queue), `PUSH`, fallback `SMS` | Scoped to active `outletId` staff; triggers acceptance SLA countdown |
| `RIDER_ASSIGNED` | Standard | `IN_APP` | Notifies kitchen of assigned rider ETA for pickup handoff |
| `ORDER_CANCELLED` | High | `IN_APP`, `PUSH` | Immediate stop-prep alert when customer/admin cancels early |
| `OUTLET_APPROVAL_DECISION` / `SETTLEMENT_DISPATCHED` | Standard | `IN_APP`, `EMAIL`, `SMS` | Communicates admin onboarding decision, commission breakdown & payout batch reference |

### 2.3 Delivery Partner Application (`Module C`)
| Template / Event | Urgency | Channels | Operational Rule |
| :--- | :--- | :--- | :--- |
| `DELIVERY_JOB_OFFER` | Critical | `IN_APP` (ring alert), `PUSH`, fallback `SMS` | Sent only to `APPROVED`, `ONLINE`, region-matched riders with acceptance timeout |
| `ORDER_READY_FOR_PICKUP` | High | `IN_APP`, `PUSH` | Alerts assigned rider that order is sealed & ready at restaurant |
| `CASH_HANDOVER_DUE` | High | `IN_APP`, `PUSH`, `SMS` | Fires when `cashOutstandingPaise` approaches/hits regional threshold |
| `SETTLEMENT_RECONCILED` / `RIDER_APPROVAL_DECISION` | Standard | `IN_APP`, `SMS` | Confirms Rudranagar/hub COD handover reconciliation & payout posting |

### 2.4 Administrator Dashboard (`Module D`)
| Alert / Event | Trigger Condition | Channels | Operational Action |
| :--- | :--- | :--- | :--- |
| `ORDER_ACCEPTANCE_TIMEOUT` | Pending order unacknowledged past SLA | `IN_APP` (Ops Queue) | Escalates to Ops/Support intervention |
| `UNASSIGNED_ORDER_SLA_ALERT` | Ready order has zero rider match / repeated declines | `IN_APP` (Dispatch Alert) | Triggers manual admin rider assignment (`Module D`) |
| `COD_DISCREPANCY_FLAGGED` | `actualDepositedPaise !== expectedPaise` on handover | `IN_APP` (Finance Alert), `EMAIL` | Flags ledger review + `AdminAuditLog` trace |
| `DISPUTED_PAYMENT_ALERT` / `NEW_COMPLAINT` | Payment `DISPUTED` or doorstep failure escalation | `IN_APP` (Support Queue) | Routes ticket to `SUPPORT_AGENT` / `FINANCE_ADMIN` |

---

## 3. Bilingual (`en-IN` / `bn-IN`) & COD Copy Policy

1. **English + Bengali parity:** Every customer, restaurant, and rider notification template supports both `en-IN` and `bn-IN` (already seeded in `NOTIFICATION_TEMPLATES` in `notifications.types.ts`) so local Gangasagar users receive native-language clarity.
2. **Payment Copy Accuracy:** Replace misleading unconditional online-refund phrasing in `ORDER_CANCELLED` (`"Any deducted amount will be refunded within 2-4 business days"`) with distinct copy:
   - Pre-collection COD cancel -> *"No cash was collected; ₹0 payable."*
   - Post-delivery COD refund / enabled online payment refund -> exact approved refund credit status.
3. **Promotional Opt-Out & Transactional Precedence:** Users can mute marketing/promotional alerts (`promotionalOptOut: true`) via notification preferences (`CP-13.08`), while safety/order-critical OTP and cancellation alerts bypass promotional opt-out on essential transactional channels.

---

## 4. Reliability, Retry, Fallback & Optional Providers

- **Deduplication (`idempotencyKey`):** Each logical alert uses a deterministic `idempotencyKey` (`orderId:templateKey:channel:version`) so queue redeliveries never spam SMS/WhatsApp credits.
- **Retry & Escalation:** Transient gateway failures retry with exponential backoff up to `maxAttempts`. Exhausted dispatches record `status: 'FAILED'` + `failureReason`, route transactional order alerts to fallback channel (`PUSH` -> `SMS` when critical, `SMS` -> `IN_APP` badge), and surface dead-letter counts in Admin Ops telemetry.
- **Configurable Providers (Phase 13):** Real SMS (`CP-13.11`) and optional WhatsApp (`CP-13.12`) providers activate strictly via validated production credentials; absent credentials keep external dispatch cleanly isolated without fabricating `SENT` / `DELIVERED` receipts (`Part 11 Rule 19`).

---

## 5. Privacy, Security & Phase 02 Deprecations

1. **PII Redaction (`sanitizeNotificationContent`):** All outgoing payloads pass sanitization to redact card numbers, CVVs, Bearer/JWT tokens, passwords, Aadhaar digits, and raw bank account numbers before logging or dispatch.
2. **Delivery OTP Isolation:** `DELIVERY_OTP` payloads route strictly to the owning `customerId`; OTP plaintext never appears in restaurant, rider, or admin notification logs.
3. **Phase 02 Template Cleanup (`CP-02.07`):** Remove `INSPECTION_COMPLETED` (*"Verified clean trust score"*) and hygiene-inspection copy inside `OUTLET_SUSPENDED` from `NOTIFICATION_TEMPLATES` during Phase 02 transformation.
