import { useCallback, useEffect, useState } from 'react';
import type { ApiResponse, RestaurantKpiDto } from '@bhojora/shared';

type TimeframeOption = 'TODAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS';

interface OutletSettlementBatch {
  batchId: string;
  batchName: string;
  periodStartIso: string;
  periodEndIso: string;
  provider: 'BANK' | 'RUPAY' | 'UPI' | 'STRIPE';
  status: 'PENDING' | 'DISPATCHED' | 'SETTLED' | 'RECONCILED';
  payoutRecords: Array<{ outletId: string; outletName: string; amountPaise: number }>;
  createdAtIso: string;
}

interface OutletSettlementsResponse {
  outletId: string;
  totalSettledPaise: number;
  batches: OutletSettlementBatch[];
}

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
 * Tenant-scoped restaurant sales, commission & settlement view (CP-07.GAP-1 / CP-11.04).
 * Calls real backend GET /api/v1/analytics/restaurant/:outletId and
 * GET /api/v1/finance/outlets/:outletId/settlements exclusively — zero fake rows.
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
  const [settlements, setSettlements] = useState<OutletSettlementsResponse | null>(null);
  const [settlementError, setSettlementError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken || !apiBase || !selectedOutletId) {
        setKpis(null);
        setSettlements(null);
        setError(null);
        setSettlementError(null);
        return;
      }

      setLoading(true);
      setError(null);
      setSettlementError(null);
      const headers = { Authorization: `Bearer ${accessToken}` };

      try {
        const [kpiResult, settleResult] = await Promise.all([
          fetch(
            `${apiBase}/api/v1/analytics/restaurant/${encodeURIComponent(selectedOutletId)}?timeframe=${encodeURIComponent(timeframe)}`,
            { headers, signal },
          )
            .then(async (res) => ({
              ok: res.ok,
              status: res.status,
              body: (await res.json()) as ApiResponse<RestaurantKpiDto>,
            }))
            .catch((err: unknown) => ({ ok: false, status: 0, err })),
          fetch(
            `${apiBase}/api/v1/finance/outlets/${encodeURIComponent(selectedOutletId)}/settlements`,
            { headers, signal },
          )
            .then(async (res) => ({
              ok: res.ok,
              status: res.status,
              body: (await res.json()) as ApiResponse<OutletSettlementsResponse>,
            }))
            .catch((err: unknown) => ({ ok: false, status: 0, err })),
        ]);

        if (signal?.aborted) {
          return;
        }

        if ('body' in kpiResult && kpiResult.ok && kpiResult.body.success) {
          setKpis(kpiResult.body.data);
          onStatusUpdate?.(
            `Loaded ${TIMEFRAME_LABELS[timeframe]} sales metrics for ${kpiResult.body.data.outletName}.`,
          );
        } else {
          const message =
            'body' in kpiResult && !kpiResult.body.success
              ? kpiResult.body.error.message
              : 'err' in kpiResult && kpiResult.err instanceof Error
                ? kpiResult.err.message
                : `Unable to load sales analytics (HTTP ${kpiResult.status}).`;
          setKpis(null);
          setError(message);
        }

        if ('body' in settleResult && settleResult.ok && settleResult.body.success) {
          setSettlements(settleResult.body.data);
        } else {
          const message =
            'body' in settleResult && !settleResult.body.success
              ? settleResult.body.error.message
              : 'err' in settleResult && settleResult.err instanceof Error
                ? settleResult.err.message
                : `Unable to load outlet settlements (HTTP ${settleResult.status}).`;
          setSettlements(null);
          setSettlementError(message);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [accessToken, apiBase, onStatusUpdate, selectedOutletId, timeframe],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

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
          <span className="badge">Server-Verified Analytics &amp; Ledger</span>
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
            onClick={() => void loadData()}
          >
            Refresh
          </button>
        </div>
      </div>

      {!accessToken || !apiBase ? (
        <p className="status-note">
          Sign in with an authorized partner account connected to the Bhojora backend to view live
          sales, commission deductions, and payout batch history.
        </p>
      ) : loading ? (
        <p className="status-note" role="status">
          Loading {TIMEFRAME_LABELS[timeframe].toLowerCase()} sales &amp; settlement records…
        </p>
      ) : (
        <>
          {error ? (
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
            aria-label="Settlement batch history"
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <span className="badge">Live Outlet Settlements</span>
                <h3 style={{ marginTop: '8px' }}>COD Settlement Batch History</h3>
              </div>
              {settlements ? (
                <span className="badge">
                  Total Settled: {formatInrFromPaise(settlements.totalSettledPaise)}
                </span>
              ) : null}
            </div>

            {settlementError ? (
              <p className="status-note" role="alert" style={{ marginTop: '8px' }}>
                {settlementError}
              </p>
            ) : !settlements || settlements.batches.length === 0 ? (
              <p className="brand-sub" style={{ marginTop: '8px' }}>
                No settlement batches recorded for this outlet yet. Batches appear here once Finance
                Admin reconciles completed COD payouts.
              </p>
            ) : (
              <ul className="checklist" style={{ marginTop: '10px' }}>
                {settlements.batches.map((batch) => {
                  const outletTotal = batch.payoutRecords.reduce(
                    (sum, rec) => sum + rec.amountPaise,
                    0,
                  );
                  return (
                    <li key={batch.batchId}>
                      <span>
                        <strong>{batch.batchName}</strong> · {batch.provider} · {batch.status} (
                        {new Date(batch.periodStartIso).toLocaleDateString()} –{' '}
                        {new Date(batch.periodEndIso).toLocaleDateString()})
                      </span>
                      <span className="badge">{formatInrFromPaise(outletTotal)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
