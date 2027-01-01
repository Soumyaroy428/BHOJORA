# Bhojora Least-Privilege Key & Access Matrix

> Never paste real secret values into this file, logs, or commits. Store all secrets only in host dashboards (Render / Vercel / GitHub Secrets).

| Key / Credential | Service | Stored In | Minimum Required Access | Unused / Remove | Rotation Cadence |
| --- | --- | --- | --- | --- | --- |
| `MONGODB_URI` | MongoDB Atlas | Render env (server-only) | `readWrite` on the single `bhojora` database only (no `atlasAdmin` / cluster delete) | Remove broad admin user from runtime URI | Every 90 days or after exposure |
| `REDIS_URL` | Redis (optional) | Render env (server-only) | Read/write keys for cache & rate limits on app DB only | Disable `FLUSHALL` / `CONFIG` commands if supported | Every 90 days |
| `JWT_ACCESS_SECRET` | Backend API | Render generated secret | Signs/verifies short-lived access tokens (`15 min`) | Never expose to frontend `VITE_*` vars | On suspected leak (forces re-login) |
| `JWT_REFRESH_SECRET` | Backend API | Render generated secret | Signs/verifies rotating refresh tokens | Separate from `JWT_ACCESS_SECRET` | On suspected leak (invalidates sessions) |
| `PAYMENT_WEBHOOK_SECRET` | Payment gateway | Render generated secret | Verifies incoming HMAC-SHA256 payment webhook signatures | Never reuse JWT secret | On gateway key roll / every 180 days |
| SMS / WhatsApp OTP key | OTP provider (when enabled) | Render env (server-only) | Send OTP templates only | No account billing or admin read scopes | Every 90–180 days |
| S3 / R2 object key | Storage (when enabled) | Render env (server-only) | `PutObject` / `GetObject` scoped to Bhojora upload bucket prefix only | No `DeleteBucket` or wildcard `*` | Every 90 days |
| `VITE_API_BASE` | 4 Web/PWA apps | Vercel env (public) | Public API origin URL only (zero secrets allowed in `VITE_*`) | Audit built `dist/` for leaked tokens | N/A (public) |

## Review Checklist
1. Confirm runtime `MONGODB_URI` user does **not** hold `atlasAdmin` or `dbAdminAnyDatabase`.
2. Confirm no `VITE_*` variable holds a private key, token, or database URI.
3. Revoke any key immediately on suspected exposure (deleting from git is not enough).
