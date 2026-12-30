import { useCallback, useEffect, useState } from 'react';
import type { ApiResponse, RestaurantKpiDto } from '@bhojora/shared';

type TimeframeOption = 'TODAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS';

const TIMEFRAME_LABELS: Readonly<Record<TimeframeOption, string>> = {
  TODAY: 'Today',
  LAST_7_DAYS: 'Last 7 days',
  LAST_30_DAYS: 'Last 30 days',
};

function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface SalesSettlementPanelProps {
  apiBase: string;
  accessToken: string | null;
  selectedOutletId: string;
  selectedOutletName: string;
  onStatusUpdate?: (msg: string) => void;
}

/**
 * Tenant-scoped restaurant sales, commission & settlement view (CP-07.GAP-1).
 * Calls real backend GET /api/v1/analytics/restaurant/:outletId exclusively —
 * never substitutes fake revenue or simulated payout rows.
 */
export function SalesSettlementPanel({
  apiBase,
  accessToken,
  selectedOutletId,
  selectedOutletName,
  onStatusUpdate,
}: SalesSettlementPanelProps) {
  const [timeframe, setTimeframe] = useState<TimeframeOption>('LAST_30_DAYS');
  const [kpis, setKpis] = useState<RestaurantKpiDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken || !apiBase || !selectedOutletId) {
        setKpis(null);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `${apiBase}/api/v1/analytics/restaurant/${encodeURIComponent(selectedOutletId)}?timeframe=${encodeURIComponent(timeframe)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal,
          },
        );
        const body = (await res.json()) as ApiResponse<RestaurantKpiDto>;
        if (!res.ok || !body.success) {
          const message = body.success
            ? `Unable to load sales analytics (HTTP ${res.status}).`
            : body.error.message;
          setKpis(null);
          setError(message);
          onStatusUpdate?.(`Sales analytics blocked (${res.status}): ${message}`);
          return;
        }
        setKpis(body.data);
        onStatusUpdate?.(
          `Loaded ${TIMEFRAME_LABELS[timeframe]} sales metrics for ${body.data.outletName}.`,
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setKpis(null);
        setError(err instanceof Error ? err.message : 'Network error loading sales analytics.');
      } finally {
        setLoading(false);
      }
    },
    [accessToken, apiBase, onStatusUpdate, selectedOutletId, timeframe],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [loadAnalytics]);

  return (
    <section className="panel" aria-label="Sales, Commission and Settlements">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div>
          <span className="badge">Server-Verified Analytics</span>
          <h2 style={{ marginTop: '8px' }}>Sales, Commission &amp; Settlements</h2>
          <p className="brand-sub">
            Outlet: <strong>{selectedOutletName}</strong> ({selectedOutletId})
          </p>
        </div>

        <div className="outlet-tabs" role="group" aria-label="Analytics timeframe">
          {(['TODAY', 'LAST_7_DAYS', 'LAST_30_DAYS'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              className="tab-btn"
              aria-pressed={timeframe === tf}
              onClick={() => setTimeframe(tf)}
            >
              {TIMEFRAME_LABELS[tf]}
            </button>
          ))}
          <button
            type="button"
            className="tab-btn"
            disabled={loading || !accessToken}
            onClick={() => void loadAnalytics()}
          >
            Refresh
          </button>
        </div>
      </div>

      {!accessToken || !apiBase ? (
        <p className="status-note">
          Sign in with an authorized partner account connected to the Bhojora backend to view live
          sales, commission deductions, and payout summaries.
        </p>
      ) : loading ? (
        <p className="status-note" role="status">
          Loading {TIMEFRAME_LABELS[timeframe].toLowerCase()} sales metrics…
        </p>
      ) : error ? (
        <p className="status-note" role="alert">
          {error}
        </p>
      ) : kpis ? (
        <>
          <div className="metrics-row">
            <div>
              <p className="metric-label">Delivered Orders</p>
              <p className="metric-val">{kpis.orderCount}</p>
            </div>
            <div>
              <p className="metric-label">Gross Revenue</p>
              <p className="metric-val">{formatInrFromPaise(kpis.grossRevenuePaise)}</p>
            </div>
            <div>
              <p className="metric-label">Commission (15%)</p>
              <p className="metric-val">{formatInrFromPaise(kpis.commissionDeductedPaise)}</p>
            </div>
            <div>
              <p className="metric-label">Net Payout</p>
              <p className="metric-val">{formatInrFromPaise(kpis.netPayoutPaise)}</p>
            </div>
            <div>
              <p className="metric-label">Avg Prep Time</p>
              <p className="metric-val">{kpis.averagePreparationTimeMinutes} mins</p>
            </div>
          </div>

          <div style={{ marginTop: '20px' }}>
            <h3>Top-Selling Dishes ({TIMEFRAME_LABELS[timeframe]})</h3>
            {kpis.topSellingItems.length === 0 ? (
              <p className="brand-sub" style={{ marginTop: '6px' }}>
                No delivered orders recorded for this outlet in the selected window yet.
              </p>
            ) : (
              <ul className="checklist" style={{ marginTop: '8px' }}>
                {kpis.topSellingItems.map((item) => (
                  <li key={item.itemId}>
                    <span>
                      {item.name} — {item.quantitySold} sold
                    </span>
                    <span className="badge">{formatInrFromPaise(item.revenuePaise)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}

      <div
        className="panel panel-alt"
        style={{ marginTop: '20px' }}
        aria-label="Settlement batch status"
      >
        <span className="badge badge-warn">Phase 11 Dependency</span>
        <h3 style={{ marginTop: '8px' }}>COD Settlement Batch History</h3>
        <p className="brand-sub" style={{ marginTop: '4px' }}>
          Outlet-scoped payout batch records are not yet exposed to partner accounts. Finance Admin
          currently reconciles settlement batches via restricted admin ledger endpoints until COD
          Finance &amp; Reconciliation (Phase 11) is enabled. No simulated payout entries are shown
          here.
        </p>
      </div>
    </section>
  );
}
