# Bhojora SLO, Error Budget & Recovery Targets

## 1. Service Level Objective (SLO)
- **Availability target:** `99.9%` of HTTP requests to `/api/v1/*` and `/ready` succeeding (non-`5xx`) over a rolling **30-day** window.
- **Latency target:** Track per-route `p95` latency via `server/src/middleware/request-context.ts` (baseline goal: `< 500 ms` on core read APIs once Render instance is warm).

## 2. Error Budget Math (30 Days)
- Total minutes in 30 days: `43,200` min
- Allowed downtime / `5xx` budget (`0.1%`): **`43.2` minutes** per rolling 30-day window (about `1.4` min/day).

## 3. Burn Policy (What Stops When Budget Is Used Up)
| Remaining 30-Day Budget | Action |
| --- | --- |
| `> 50%` | Normal feature releases permitted. |
| `25% – 50%` | Pause non-essential UI experiments; prioritize reliability fixes and root-cause reviews. |
| `< 25%` or `0%` | **Release freeze** on non-critical changes. Ship only bug fixes, rollbacks, or reliability improvements until error rate recovers. |

## 4. Recovery Targets (Owner to Confirm)
| Metric | Meaning | Current Target | Verification Status |
| --- | --- | --- | --- |
| **RTO** | Maximum acceptable downtime after an outage | _TBD by owner (e.g., 1 h / 4 h)_ | Pending owner confirmation |
| **RPO** | Maximum acceptable data loss window | _TBD by owner (e.g., 15 min / 24 h)_ | Verify against Atlas backup plan via `BACKUP_RESTORE_DRILL.md` |

## 5. External Monitoring Notes
- Point an external 1–5 min uptime check (e.g., UptimeRobot / BetterStack) at `https://bhojora-backend.onrender.com/ready` alerting after **2 consecutive failures**.
- Do not rely on Render free tier sleep behavior without external monitoring or upgrading to an always-on instance.
