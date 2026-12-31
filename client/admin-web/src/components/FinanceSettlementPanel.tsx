import { useCallback, useEffect, useState, type FormEvent } from 'react';

interface SettlementBatchDto {
  batchId: string;
  batchName: string;
  status: 'PENDING' | 'DISPATCHED' | 'SETTLED' | 'RECONCILED';
  totalPaise: number;
  provider: 'BANK' | 'RUPAY' | 'UPI' | 'STRIPE';
  createdAtIso: string;
}

interface RefundRecordDto {
  refundId: string;
  orderId: string;
  paymentId: string;
  customerId: string;
  amountPaise: number;
  reason: string;
  status:
    'REQUESTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
}

interface RiderCodBalanceDto {
  partnerId: string;
  totalCollectedPaise: number;
  totalHandedOverPaise: number;
  outstandingPaise: number;
  collectionsCount: number;
  handoversCount: number;
}

interface CodSummaryDto {
  totalCollectedPaise: number;
  totalHandedOverPaise: number;
  totalOutstandingPaise: number;
  totalDiscrepancyPaise: number;
  collectionsCount: number;
  handoversCount: number;
  riders: RiderCodBalanceDto[];
}

const PHASE1_HUB_REGIONS = [
  { id: 'region_5_rudranagar_bazar', label: 'Rudranagar Bazar (Hub · 10 km)' },
  { id: 'region_2_krishnanagar', label: 'Krishnanagar (5 km)' },
  { id: 'region_4_kalibazar', label: 'Kalibazar (5 km)' },
] as const;

function formatInr(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

interface Props {
  apiBase: string;
  accessToken: string | null;
  mfaVerified: boolean;
  onStatusUpdate: (message: string) => void;
}

export function FinanceSettlementPanel({
  apiBase,
  accessToken,
  mfaVerified,
  onStatusUpdate,
}: Props) {
  const [refunds, setRefunds] = useState<RefundRecordDto[]>([]);
  const [batches, setBatches] = useState<SettlementBatchDto[]>([]);
  const [codSummary, setCodSummary] = useState<CodSummaryDto | null>(null);
  const [codError, setCodError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Handover recording form state (CP-12.03)
  const [handoverPartnerId, setHandoverPartnerId] = useState('');
  const [expectedPaiseInput, setExpectedPaiseInput] = useState('');
  const [actualPaiseInput, setActualPaiseInput] = useState('');
  const [hubRegionId, setHubRegionId] = useState<string>('region_5_rudranagar_bazar');
  const [handoverNote, setHandoverNote] = useState('');
  const [handoverSubmitting, setHandoverSubmitting] = useState(false);
  const [handoverError, setHandoverError] = useState<string | null>(null);
  const [handoverSuccess, setHandoverSuccess] = useState<string | null>(null);

  const loadFinanceReview = useCallback(async () => {
    if (!apiBase || !accessToken) {
      return;
    }
    setLoading(true);
    setCodError(null);
    try {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };
      const [refundRes, batchRes, codRes] = await Promise.all([
        fetch(`${apiBase}/api/v1/finance/refunds`, { headers }),
        fetch(`${apiBase}/api/v1/finance/settlement-batches`, { headers }),
        fetch(`${apiBase}/api/v1/finance/cod/summary`, { headers }),
      ]);

      if (refundRes.ok) {
        const payload = await refundRes.json();
        setRefunds((payload.data?.refunds ?? []) as RefundRecordDto[]);
      }
      if (batchRes.ok) {
        const payload = await batchRes.json();
        setBatches((payload.data?.batches ?? []) as SettlementBatchDto[]);
      }

      if (codRes.ok) {
        const payload = await codRes.json();
        setCodSummary((payload.data?.summary ?? null) as CodSummaryDto | null);
      } else {
        const payload = (await codRes.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setCodSummary(null);
        setCodError(
          payload?.error?.message || `Unable to load COD summary (HTTP ${codRes.status}).`,
        );
      }
    } catch {
      onStatusUpdate('Unable to load finance refunds, settlements, and COD reconciliation.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, apiBase, onStatusUpdate]);

  useEffect(() => {
    void loadFinanceReview();
  }, [loadFinanceReview]);

  async function handleRecordHandover(e: FormEvent) {
    e.preventDefault();
    setHandoverError(null);
    setHandoverSuccess(null);

    if (!apiBase || !accessToken || !mfaVerified) {
      setHandoverError('Verified step-up MFA admin session required to record a COD handover.');
      return;
    }

    const partnerId = handoverPartnerId.trim();
    if (!partnerId) {
      setHandoverError('Rider partner ID is required.');
      return;
    }
    if (expectedPaiseInput.trim() === '' || actualPaiseInput.trim() === '') {
      setHandoverError('Both expected and actual paise amounts are required.');
      return;
    }
    const expectedPaise = Number(expectedPaiseInput);
    const actualPaise = Number(actualPaiseInput);
    if (!Number.isInteger(expectedPaise) || expectedPaise < 0) {
      setHandoverError('Expected amount must be a non-negative integer in paise.');
      return;
    }
    if (!Number.isInteger(actualPaise) || actualPaise < 0) {
      setHandoverError('Actual amount must be a non-negative integer in paise.');
      return;
    }

    setHandoverSubmitting(true);
    try {
      const res = await fetch(`${apiBase}/api/v1/finance/cod/handovers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          partnerId,
          expectedPaise,
          actualPaise,
          hubRegionId,
          ...(handoverNote.trim() ? { note: handoverNote.trim() } : {}),
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: { handover?: { handoverId: string; status: string; discrepancyPaise: number } };
        error?: { message?: string };
      } | null;
      if (!res.ok || !payload?.success || !payload.data?.handover) {
        setHandoverError(payload?.error?.message || `Handover failed (HTTP ${res.status}).`);
        return;
      }
      const { handoverId, status, discrepancyPaise } = payload.data.handover;
      const msg = `Recorded COD handover ${handoverId.slice(0, 8)} for ${partnerId} (${status}, Δ ${formatInr(discrepancyPaise)}).`;
      setHandoverSuccess(msg);
      onStatusUpdate(msg);
      setHandoverPartnerId('');
      setExpectedPaiseInput('');
      setActualPaiseInput('');
      setHandoverNote('');
      await loadFinanceReview();
    } catch {
      setHandoverError('Network error while recording COD cash handover.');
    } finally {
      setHandoverSubmitting(false);
    }
  }

  const pendingRefunds = refunds.filter((refund) =>
    ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'].includes(refund.status),
  );

  return (
    <section className="panel panel-alt" aria-label="Finance, COD reconciliation and settlements">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div>
          <h2>Finance, COD Reconciliation &amp; Settlements</h2>
          <p className="brand-sub">
            Review Gangasagar COD cash balances, record verified hub handovers, and monitor refunds
            and outlet settlement batches. Finance actions require verified step-up MFA.
          </p>
        </div>
        <button
          type="button"
          className="filter-btn"
          disabled={!accessToken || loading}
          onClick={() => void loadFinanceReview()}
        >
          {loading ? 'Refreshing…' : 'Refresh Ledger'}
        </button>
      </div>

      {!mfaVerified ? (
        <p className="status-note">
          Verified step-up MFA required before viewing live COD summary or recording hub cash
          handovers.
        </p>
      ) : null}

      {/* --- Live COD Cash Reconciliation Summary (CP-12.03) --- */}
      <h3 style={{ marginTop: '1rem' }}>COD Cash Reconciliation Summary</h3>
      {codError ? (
        <p className="status-note" role="alert">
          {codError}
        </p>
      ) : codSummary ? (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '0.75rem',
              marginTop: '0.5rem',
            }}
          >
            <div className="panel">
              <div className="brand-sub">Total Collected</div>
              <strong>{formatInr(codSummary.totalCollectedPaise)}</strong>
              <div className="brand-sub">{codSummary.collectionsCount} collections</div>
            </div>
            <div className="panel">
              <div className="brand-sub">Handed Over</div>
              <strong>{formatInr(codSummary.totalHandedOverPaise)}</strong>
              <div className="brand-sub">{codSummary.handoversCount} handovers</div>
            </div>
            <div className="panel">
              <div className="brand-sub">Outstanding Due</div>
              <strong>{formatInr(codSummary.totalOutstandingPaise)}</strong>
            </div>
            <div className="panel">
              <div className="brand-sub">Total Discrepancy</div>
              <strong>{formatInr(codSummary.totalDiscrepancyPaise)}</strong>
            </div>
          </div>

          <div className="queue-list" style={{ marginTop: '0.75rem' }}>
            {codSummary.riders.length === 0 ? (
              <p className="status-note">No rider COD collections or handovers recorded yet.</p>
            ) : (
              codSummary.riders.map((rider) => (
                <div key={rider.partnerId} className="queue-item">
                  <div>
                    <strong>{rider.partnerId}</strong>
                    <div className="brand-sub">
                      Collected {formatInr(rider.totalCollectedPaise)} · Handed Over{' '}
                      {formatInr(rider.totalHandedOverPaise)} · Due{' '}
                      <strong>{formatInr(rider.outstandingPaise)}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="filter-btn"
                    onClick={() => {
                      setHandoverPartnerId(rider.partnerId);
                      setExpectedPaiseInput(String(Math.max(0, rider.outstandingPaise)));
                      setActualPaiseInput(String(Math.max(0, rider.outstandingPaise)));
                      setHandoverError(null);
                      setHandoverSuccess(null);
                    }}
                  >
                    Pre-fill Handover
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <p className="status-note">
          {loading ? 'Loading live COD summary…' : 'Sign in with MFA to load COD reconciliation.'}
        </p>
      )}

      {/* --- Record Hub COD Handover Form --- */}
      <form
        onSubmit={(e) => void handleRecordHandover(e)}
        className="panel"
        style={{ marginTop: '1rem' }}
        aria-label="Record rider COD cash handover"
      >
        <h3 style={{ marginTop: 0 }}>Record Hub COD Cash Handover</h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div className="field">
            <label htmlFor="codPartnerId">Rider Partner ID</label>
            <input
              id="codPartnerId"
              type="text"
              required
              value={handoverPartnerId}
              onChange={(e) => setHandoverPartnerId(e.target.value)}
              placeholder="e.g. del_gs_001"
            />
          </div>
          <div className="field">
            <label htmlFor="codExpectedPaise">Expected Amount (Paise)</label>
            <input
              id="codExpectedPaise"
              type="number"
              min={0}
              step={1}
              required
              value={expectedPaiseInput}
              onChange={(e) => setExpectedPaiseInput(e.target.value)}
              placeholder="e.g. 50000 (= ₹500)"
            />
          </div>
          <div className="field">
            <label htmlFor="codActualPaise">Actual Received (Paise)</label>
            <input
              id="codActualPaise"
              type="number"
              min={0}
              step={1}
              required
              value={actualPaiseInput}
              onChange={(e) => setActualPaiseInput(e.target.value)}
              placeholder="e.g. 50000 (= ₹500)"
            />
          </div>
          <div className="field">
            <label htmlFor="codHubRegion">Gangasagar Hub Region</label>
            <select
              id="codHubRegion"
              value={hubRegionId}
              onChange={(e) => setHubRegionId(e.target.value)}
            >
              {PHASE1_HUB_REGIONS.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field" style={{ marginTop: '0.5rem' }}>
          <label htmlFor="codHandoverNote">Audit Note (Optional)</label>
          <input
            id="codHandoverNote"
            type="text"
            maxLength={300}
            value={handoverNote}
            onChange={(e) => setHandoverNote(e.target.value)}
            placeholder="Receipt ref or cash count note"
          />
        </div>
        {handoverError ? (
          <p className="status-note" role="alert">
            {handoverError}
          </p>
        ) : null}
        {handoverSuccess ? (
          <p className="status-note" role="status">
            {handoverSuccess}
          </p>
        ) : null}
        <button
          type="submit"
          className="btn-primary"
          disabled={!accessToken || !mfaVerified || handoverSubmitting}
          style={{ marginTop: '0.5rem' }}
        >
          {handoverSubmitting ? 'Recording Handover…' : 'Record Verified COD Handover'}
        </button>
      </form>

      <h3 style={{ marginTop: '1.25rem' }}>Pending Refunds</h3>
      <div className="queue-list">
        {loading ? <p className="status-note">Loading finance review queue…</p> : null}
        {pendingRefunds.length === 0 ? (
          <p className="status-note">No pending refunds requiring finance review.</p>
        ) : (
          pendingRefunds.map((refund) => (
            <div key={refund.refundId} className="queue-item">
              <div>
                <strong>{refund.orderId}</strong>
                <div className="brand-sub">
                  {refund.reason} · {formatInr(refund.amountPaise)} · {refund.status}
                </div>
              </div>
              <span className="pill">{refund.status}</span>
            </div>
          ))
        )}
      </div>

      <h3>Settlement Batches</h3>
      <div className="queue-list">
        {batches.length === 0 ? (
          <p className="status-note">No settlement batches created yet.</p>
        ) : (
          batches.map((batch) => (
            <div key={batch.batchId} className="queue-item">
              <div>
                <strong>{batch.batchName}</strong>
                <div className="brand-sub">
                  {batch.provider} · {formatInr(batch.totalPaise)} · {batch.status}
                </div>
              </div>
              <span className="pill">{batch.status}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
