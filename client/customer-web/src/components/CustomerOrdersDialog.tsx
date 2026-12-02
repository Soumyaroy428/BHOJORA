import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  formatInrFromPaise,
  ORDER_CANCEL_REASON_LABELS,
  ORDER_STATUS_LABELS,
  type OrderCancelReason,
  type OrderDto,
  type OrderEventDto,
  type OrderTrackingDto,
  type SafetyComplaintCategory,
  type SupportTicketCategory,
} from '@bhojora/shared';
import { useDialogLightDismiss } from '../hooks/useDialogLightDismiss';
import {
  ALL_ORDER_COMPLAINT_CATEGORIES,
  ORDER_COMPLAINT_CATEGORY_LABELS,
  SAFETY_CATEGORY_LABELS,
  type OrderComplaintSummary,
} from '../lib/orderHelpers';

const CUSTOMER_CANCEL_OPTIONS: ReadonlyArray<OrderCancelReason> = [
  'CUSTOMER_CHANGED_MIND',
  'ORDERED_BY_MISTAKE',
  'DELIVERY_DELAY',
];

const SAFETY_CATEGORY_KEYS = Object.keys(SAFETY_CATEGORY_LABELS) as SafetyComplaintCategory[];

interface CustomerOrdersDialogProps {
  open: boolean;
  orders: readonly OrderDto[];
  selectedOrderId: string | null;
  tracking: OrderTrackingDto | null;
  events: readonly OrderEventDto[];
  complaints: readonly OrderComplaintSummary[];
  isLiveServerMode: boolean;
  loadingOrders: boolean;
  cancellingOrder: boolean;
  submittingComplaint: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  onSelectOrder: (orderId: string) => void;
  onRefreshTracking: (orderId: string) => void;
  onCancelOrder: (orderId: string, reasonCode: OrderCancelReason, note: string) => void;
  onSimulatePreviewNextStep: (orderId: string) => void;
  onReorderItems: (order: OrderDto) => void;
  onOpenRestaurantProfile?: (order: OrderDto) => void;
  onSubmitOrderComplaint: (params: {
    order: OrderDto;
    category: SupportTicketCategory;
    safetyCategory?: SafetyComplaintCategory;
    subject?: string;
    description: string;
  }) => Promise<boolean> | boolean;
  onSubmitOrderReview?: (params: {
    order: OrderDto;
    foodRating: number;
    restaurantRating: number;
    deliveryRating: number;
    comment: string;
  }) => Promise<boolean> | boolean;
  onOpenAuthModal: () => void;
  onClose: () => void;
}

function formatShortTime(iso: string | null): string {
  if (!iso) {
    return 'Pending';
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CustomerOrdersDialog({
  open,
  orders,
  selectedOrderId,
  tracking,
  events,
  complaints,
  isLiveServerMode,
  loadingOrders,
  cancellingOrder,
  submittingComplaint,
  statusMessage,
  errorMessage,
  onSelectOrder,
  onRefreshTracking,
  onCancelOrder,
  onSimulatePreviewNextStep,
  onReorderItems,
  onOpenRestaurantProfile,
  onSubmitOrderComplaint,
  onSubmitOrderReview,
  onOpenAuthModal,
  onClose,
}: CustomerOrdersDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useDialogLightDismiss(dialogRef);

  const [activeTab, setActiveTab] = useState<'orders' | 'complaints'>('orders');
  const [cancelReason, setCancelReason] = useState<OrderCancelReason>('CUSTOMER_CHANGED_MIND');
  const [cancelNote, setCancelNote] = useState('');

  // Reviews state
  const [foodRating, setFoodRating] = useState(5);
  const [restaurantRating, setRestaurantRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmittedOrderIds, setReviewSubmittedOrderIds] = useState<string[]>([]);
  const [submittingReview, setSubmittingReview] = useState(false);

  // All-Orders Complaint Form state
  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [complaintOrderId, setComplaintOrderId] = useState<string>('');
  const [complaintCategory, setComplaintCategory] =
    useState<SupportTicketCategory>('MISSING_ITEMS');
  const [safetyCategory, setSafetyCategory] =
    useState<SafetyComplaintCategory>('HYGIENE_PACKAGING');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintDesc, setComplaintDesc] = useState('');
  const [complaintFeedback, setComplaintFeedback] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const activeOrder =
    orders.find((o) => o.orderId === selectedOrderId) ?? (orders.length > 0 ? orders[0]! : null);
  const resolvedComplaintOrder = orders.find((o) => o.orderId === complaintOrderId) ?? activeOrder;
  const activeOrderComplaints = activeOrder
    ? complaints.filter((c) => c.orderId === activeOrder.orderId)
    : [];
  const reviewSubmitted = activeOrder
    ? reviewSubmittedOrderIds.includes(activeOrder.orderId)
    : false;
  const canSimulateAdvance =
    !isLiveServerMode &&
    activeOrder !== null &&
    activeOrder.status !== 'DELIVERED' &&
    activeOrder.status !== 'CANCELLED';

  useEffect(() => {
    if (activeOrder && (!complaintOrderId || !orders.some((o) => o.orderId === complaintOrderId))) {
      setComplaintOrderId(activeOrder.orderId);
    }
  }, [activeOrder, complaintOrderId, orders]);

  async function handleComplaintFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetOrder = activeTab === 'complaints' ? resolvedComplaintOrder : activeOrder;
    if (!targetOrder || complaintDesc.trim().length < 10) {
      return;
    }
    setComplaintFeedback(null);
    const ok = await onSubmitOrderComplaint({
      order: targetOrder,
      category: complaintCategory,
      ...(complaintCategory === 'FOOD_SAFETY' ? { safetyCategory } : {}),
      ...(complaintSubject.trim() ? { subject: complaintSubject.trim() } : {}),
      description: complaintDesc.trim(),
    });
    if (ok) {
      setComplaintDesc('');
      setComplaintSubject('');
      setShowComplaintForm(false);
      setComplaintFeedback(
        `Complaint registered for order ${targetOrder.orderNumber}. Track live case status below.`,
      );
    }
  }

  async function handleReviewSubmit() {
    if (!activeOrder || !reviewComment.trim()) {
      return;
    }
    setSubmittingReview(true);
    try {
      const ok = onSubmitOrderReview
        ? await onSubmitOrderReview({
            order: activeOrder,
            foodRating,
            restaurantRating,
            deliveryRating,
            comment: reviewComment.trim(),
          })
        : true;
      if (ok) {
        setReviewSubmittedOrderIds((prev) =>
          prev.includes(activeOrder.orderId) ? prev : [...prev, activeOrder.orderId],
        );
        setReviewComment('');
      }
    } finally {
      setSubmittingReview(false);
    }
  }

  function renderComplaintForm(targetOrder: OrderDto, allowOrderSelector: boolean) {
    const isSafety = complaintCategory === 'FOOD_SAFETY';
    return (
      <form
        className="order-complaint-form"
        onSubmit={(e) => void handleComplaintFormSubmit(e)}
        aria-label="Submit Order Complaint Form"
      >
        {allowOrderSelector && orders.length > 1 ? (
          <label className="order-complaint-label">
            Select Order:
            <select
              id="complaintOrderSelect"
              className="discovery-select"
              value={targetOrder.orderId}
              onChange={(e) => setComplaintOrderId(e.target.value)}
            >
              {orders.map((ord) => (
                <option key={ord.orderId} value={ord.orderId}>
                  {ord.orderNumber} · {ord.brandName} ({ORDER_STATUS_LABELS[ord.status]} ·{' '}
                  {ord.formattedTotalPayableInr})
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="order-complaint-label">
          Complaint Category:
          <select
            id="complaintCategorySelect"
            className="discovery-select"
            value={complaintCategory}
            onChange={(e) => setComplaintCategory(e.target.value as SupportTicketCategory)}
          >
            {ALL_ORDER_COMPLAINT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {ORDER_COMPLAINT_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </label>

        {isSafety ? (
          <>
            <p className="order-safety-notice">
              <em>Statutory Notice:</em> Food-safety allegations are triaged immediately (P1 SLA) by
              Bhojora Trust &amp; Safety and remain distinct from confirmed audit findings until
              verified.
            </p>
            <label className="order-complaint-label">
              Food Safety Hazard Detail:
              <select
                id="safetyCategorySelect"
                className="discovery-select"
                value={safetyCategory}
                onChange={(e) => setSafetyCategory(e.target.value as SafetyComplaintCategory)}
              >
                {SAFETY_CATEGORY_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {SAFETY_CATEGORY_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : null}

        <label className="order-complaint-label">
          Short Subject (optional):
          <input
            id="complaintSubjectInput"
            type="text"
            className="cart-coupon-input"
            maxLength={160}
            placeholder={`e.g. Issue with ${targetOrder.orderNumber}`}
            value={complaintSubject}
            onChange={(e) => setComplaintSubject(e.target.value)}
          />
        </label>

        <label className="order-complaint-label">
          Describe your complaint (min 10 characters):
          <textarea
            id="complaintDescriptionInput"
            className="cart-coupon-input"
            rows={3}
            minLength={10}
            maxLength={2000}
            required
            placeholder="Share exact details (missing items, delay, temperature, seal condition, refund query)..."
            value={complaintDesc}
            onChange={(e) => setComplaintDesc(e.target.value)}
            style={{ resize: 'vertical', minHeight: '68px' }}
          />
        </label>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            type="submit"
            id="submitOrderComplaintBtn"
            className="btn btn-primary"
            style={{ minHeight: '40px', padding: '6px 16px', fontSize: '13px' }}
            disabled={submittingComplaint || complaintDesc.trim().length < 10}
          >
            {submittingComplaint
              ? 'Submitting Complaint…'
              : isSafety
                ? 'Submit Safety Complaint'
                : 'Submit Order Complaint'}
          </button>
          {complaintDesc.trim().length > 0 && complaintDesc.trim().length < 10 ? (
            <span style={{ fontSize: '12px', color: 'var(--terracotta-dark)' }}>
              Enter {10 - complaintDesc.trim().length} more character(s).
            </span>
          ) : null}
        </div>
      </form>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      id="customerOrdersModal"
      className="trust-dialog orders-dialog"
      closedby="any"
      aria-labelledby="ordersModalTitle"
      onClose={onClose}
    >
      <div className="modal-header">
        <div>
          <h2 id="ordersModalTitle" style={{ fontSize: '18px' }}>
            Your Orders &amp; Live Lifecycle Tracking
          </h2>
          <p className="menu-source-note">
            {isLiveServerMode
              ? 'Server-backed order state machine with append-only event audit ledger.'
              : 'Kolkata preview lifecycle mode — place an order from Cart or test cancellation & state transitions.'}
          </p>
        </div>
        <form method="dialog">
          <button type="submit" className="modal-close" aria-label="Close orders dialog">
            &times;
          </button>
        </form>
      </div>

      {statusMessage ? (
        <div className="cart-banner-success" role="status" aria-live="polite">
          {statusMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div className="cart-banner-error" role="alert">
          {errorMessage}
        </div>
      ) : null}

      {complaintFeedback ? (
        <div className="cart-banner-success" role="status" aria-live="polite">
          {complaintFeedback}
        </div>
      ) : null}

      {orders.length > 0 ? (
        <div className="orders-mode-tabs" role="tablist" aria-label="Orders and Complaints Menu">
          <button
            type="button"
            id="ordersTabBtn"
            role="tab"
            aria-selected={activeTab === 'orders'}
            className={activeTab === 'orders' ? 'chip active' : 'chip'}
            onClick={() => setActiveTab('orders')}
          >
            All Orders ({orders.length})
          </button>
          <button
            type="button"
            id="ordersComplaintsTabBtn"
            role="tab"
            aria-selected={activeTab === 'complaints'}
            className={activeTab === 'complaints' ? 'chip active' : 'chip'}
            onClick={() => {
              setComplaintFeedback(null);
              setActiveTab('complaints');
            }}
          >
            ⚠️ Complaints Center ({complaints.length})
          </button>
        </div>
      ) : null}

      {loadingOrders && orders.length === 0 ? (
        <div className="cart-empty-state" role="status" aria-live="polite">
          <p>Loading your Kolkata order history…</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="cart-empty-state" role="status" aria-live="polite">
          <p style={{ fontWeight: 700, color: 'var(--neutral-950)', marginBottom: '6px' }}>
            No orders placed yet
          </p>
          <p style={{ fontSize: '13px', color: 'var(--neutral-600)', marginBottom: '16px' }}>
            Add dishes from any inspected Kolkata kitchen, review your server-signed quote, and
            place an idempotent order from your Cart.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Discover Kitchens
            </button>
            {!isLiveServerMode ? (
              <button type="button" className="btn btn-outline" onClick={onOpenAuthModal}>
                Sign In for Live Orders
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="orders-stack">
          {activeTab === 'complaints' ? (
            <section className="order-detail-panel" aria-label="All Orders Complaints Center">
              <div>
                <h3 className="orders-section-heading" style={{ marginBottom: '4px' }}>
                  Complaints Center — All Orders ({orders.length})
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--neutral-600)', margin: 0 }}>
                  Raise an issue for any order (confirming, preparing, out for delivery, delivered,
                  or cancelled) and track support SLA progress.
                </p>
              </div>

              {resolvedComplaintOrder ? renderComplaintForm(resolvedComplaintOrder, true) : null}

              <div>
                <h4 className="orders-section-heading">
                  Submitted Order Complaints ({complaints.length})
                </h4>
                {complaints.length === 0 ? (
                  <p style={{ fontSize: '13px', color: 'var(--neutral-600)', margin: 0 }}>
                    No complaints raised yet. Select any order above to open a support or safety
                    ticket.
                  </p>
                ) : (
                  <ul className="order-complaints-list">
                    {complaints.map((item) => (
                      <li key={item.id} className="order-complaint-card">
                        <div className="order-complaint-card-top">
                          <div>
                            <strong>{item.subject}</strong>
                            <div className="order-detail-sub">
                              {item.orderNumber} · {item.brandName} ·{' '}
                              {ORDER_COMPLAINT_CATEGORY_LABELS[item.category]}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <span className="order-status-chip">{item.priority}</span>
                            <span className="order-status-chip status-confirmed">
                              {item.status}
                            </span>
                          </div>
                        </div>
                        <p className="order-complaint-desc">{item.description}</p>
                        <div className="order-complaint-card-foot">
                          <span>
                            Case #{item.id} · {formatShortTime(item.createdAt)}
                          </span>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ minHeight: '34px', padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => {
                              onSelectOrder(item.orderId);
                              setActiveTab('orders');
                            }}
                          >
                            View Order
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : (
            <>
              <section aria-label="Order History Selector">
                <h3 className="orders-section-heading">Order History ({orders.length})</h3>
                <ul className="orders-history-list">
                  {orders.map((order) => {
                    const isSelected = activeOrder?.orderId === order.orderId;
                    return (
                      <li key={order.orderId}>
                        <button
                          type="button"
                          className={`order-history-pill ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => onSelectOrder(order.orderId)}
                        >
                          <span className="order-history-number">{order.orderNumber}</span>
                          <span className="order-history-brand">{order.brandName}</span>
                          <span
                            className={`order-status-chip status-${order.status.toLowerCase()}`}
                          >
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                          <span className="order-history-total">
                            {order.formattedTotalPayableInr}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {activeOrder ? (
                <div className="order-detail-panel">
                  <div className="order-detail-top">
                    <div>
                      <div className="order-detail-title">
                        {activeOrder.orderNumber} · {activeOrder.brandName}
                      </div>
                      <div className="order-detail-sub">
                        {activeOrder.outletName} · Delivering to {activeOrder.addressSnapshot.label}{' '}
                        ({activeOrder.addressSnapshot.locality})
                      </div>
                    </div>
                    <div className="order-detail-actions-top">
                      <span
                        className={`order-status-chip status-${activeOrder.status.toLowerCase()}`}
                      >
                        {ORDER_STATUS_LABELS[activeOrder.status]}
                      </span>
                      {onOpenRestaurantProfile ? (
                        <button
                          type="button"
                          id="orderViewRestaurantProfileBtn"
                          className="btn btn-outline"
                          style={{ minHeight: '44px', padding: '6px 12px', fontSize: '12px' }}
                          onClick={() => onOpenRestaurantProfile(activeOrder)}
                        >
                          🏪 Restaurant Profile &amp; Kitchen Pics
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: '44px', padding: '6px 12px', fontSize: '12px' }}
                        onClick={() => onRefreshTracking(activeOrder.orderId)}
                      >
                        Refresh Status
                      </button>
                    </div>
                  </div>

                  {activeOrder.deliveryOtp && activeOrder.status !== 'CANCELLED' ? (
                    <div className="order-otp-banner">
                      <span>
                        Handover PIN for Rider: <strong>{activeOrder.deliveryOtp}</strong>
                      </span>
                      <span>Est. {activeOrder.estimatedDeliveryMinutes} mins</span>
                    </div>
                  ) : null}

                  {tracking ? (
                    <section aria-label="Order Lifecycle Progress">
                      <h3 className="orders-section-heading">Lifecycle Stage</h3>
                      <ol className="order-stepper-list">
                        {tracking.steps.map((step) => (
                          <li key={step.status} className={`order-step-item is-${step.state}`}>
                            <div className="order-step-dot" aria-hidden="true" />
                            <div className="order-step-body">
                              <span className="order-step-label">{step.label}</span>
                              <span className="order-step-time">
                                {formatShortTime(step.timestamp)}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </section>
                  ) : null}

                  {canSimulateAdvance ? (
                    <div className="order-sim-bar">
                      <span>
                        Preview State Machine Tester: advance kitchen/rider state to see customer
                        cancel lock once <strong>PREPARING</strong> begins.
                      </span>
                      <button
                        type="button"
                        id="simulateAdvanceOrderBtn"
                        className="btn btn-outline"
                        style={{ minHeight: '44px', padding: '6px 12px', fontSize: '12px' }}
                        onClick={() => onSimulatePreviewNextStep(activeOrder.orderId)}
                      >
                        Advance Next Stage →
                      </button>
                    </div>
                  ) : null}

                  <section aria-label="Ordered Dishes">
                    <h3 className="orders-section-heading">
                      Items ({activeOrder.items.length}) · Total{' '}
                      {activeOrder.formattedTotalPayableInr}
                    </h3>
                    <ul className="order-items-snapshot-list">
                      {activeOrder.items.map((item) => (
                        <li key={item.orderItemId} className="order-snapshot-row">
                          <div>
                            <strong>
                              {item.quantity} × {item.title}
                            </strong>
                            {item.selectionSummary ? (
                              <div className="cart-line-options">{item.selectionSummary}</div>
                            ) : null}
                          </div>
                          <span>{item.formattedLineTotalInr}</span>
                        </li>
                      ))}
                    </ul>
                    {activeOrder.specialInstructions ? (
                      <p className="order-instructions-note">
                        Note: {activeOrder.specialInstructions}
                      </p>
                    ) : null}
                  </section>

                  {activeOrder.cancellation ? (
                    <div className="cart-banner-error" role="status">
                      <strong>
                        Cancelled ({ORDER_CANCEL_REASON_LABELS[activeOrder.cancellation.reasonCode]}
                        )
                      </strong>{' '}
                      · Refund status: <code>{activeOrder.cancellation.refundStatus}</code> (
                      {formatInrFromPaise(activeOrder.cancellation.refundAmountPaise)})
                      {activeOrder.cancellation.note ? ` · "${activeOrder.cancellation.note}"` : ''}
                    </div>
                  ) : (
                    <section className="order-cancel-box" aria-label="Cancellation Policy">
                      <div className="order-cancel-policy-copy">
                        <strong>Cancellation Policy:</strong>{' '}
                        {activeOrder.cancellationEligibility.reason}
                      </div>
                      {activeOrder.cancellationEligibility.customerCanCancel ? (
                        <div className="order-cancel-form">
                          <div className="order-cancel-fields">
                            <label htmlFor="orderCancelReasonSelect">Cancellation reason</label>
                            <select
                              id="orderCancelReasonSelect"
                              className="discovery-select"
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value as OrderCancelReason)}
                            >
                              {CUSTOMER_CANCEL_OPTIONS.map((code) => (
                                <option key={code} value={code}>
                                  {ORDER_CANCEL_REASON_LABELS[code]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="order-cancel-fields">
                            <label htmlFor="orderCancelNoteInput">Optional note</label>
                            <input
                              id="orderCancelNoteInput"
                              type="text"
                              className="cart-coupon-input"
                              maxLength={240}
                              placeholder="Why are you cancelling?"
                              value={cancelNote}
                              onChange={(e) => setCancelNote(e.target.value)}
                            />
                          </div>
                          <button
                            type="button"
                            id="cancelOrderBtn"
                            className="btn btn-outline order-cancel-submit-btn"
                            disabled={cancellingOrder}
                            onClick={() =>
                              onCancelOrder(activeOrder.orderId, cancelReason, cancelNote)
                            }
                          >
                            {cancellingOrder ? 'Cancelling Order…' : 'Cancel Order'}
                          </button>
                        </div>
                      ) : null}
                    </section>
                  )}

                  <section
                    className="order-cancel-box order-complaints-panel"
                    aria-label="Order Complaints and Support"
                  >
                    <div className="order-complaints-header">
                      <div>
                        <h3 className="orders-section-heading" style={{ margin: 0 }}>
                          Order Complaints &amp; Support ({activeOrderComplaints.length})
                        </h3>
                        <p
                          style={{
                            fontSize: '12px',
                            color: 'var(--neutral-600)',
                            margin: '2px 0 0',
                          }}
                        >
                          Available for all orders — report missing items, delays, payment disputes,
                          or food-safety issues.
                        </p>
                      </div>
                      <button
                        type="button"
                        id="toggleOrderComplaintBtn"
                        className="btn btn-outline"
                        style={{ fontSize: '12px', padding: '6px 12px', minHeight: '36px' }}
                        onClick={() => {
                          setComplaintFeedback(null);
                          setShowComplaintForm((prev) => !prev);
                        }}
                      >
                        {showComplaintForm ? 'Hide Complaint Form' : '⚠️ Raise Complaint'}
                      </button>
                    </div>

                    {showComplaintForm ? renderComplaintForm(activeOrder, false) : null}

                    {activeOrderComplaints.length > 0 ? (
                      <ul className="order-complaints-list" style={{ marginTop: '10px' }}>
                        {activeOrderComplaints.map((item) => (
                          <li key={item.id} className="order-complaint-card">
                            <div className="order-complaint-card-top">
                              <div>
                                <strong>{item.subject}</strong>
                                <div className="order-detail-sub">
                                  Case #{item.id} · {ORDER_COMPLAINT_CATEGORY_LABELS[item.category]}
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                <span className="order-status-chip">{item.priority}</span>
                                <span className="order-status-chip status-confirmed">
                                  {item.status}
                                </span>
                              </div>
                            </div>
                            <p className="order-complaint-desc">{item.description}</p>
                          </li>
                        ))}
                      </ul>
                    ) : !showComplaintForm ? (
                      <p
                        style={{ fontSize: '12px', color: 'var(--neutral-600)', margin: '8px 0 0' }}
                      >
                        No complaints filed for {activeOrder.orderNumber}. Click{' '}
                        <strong>Raise Complaint</strong> above if you need assistance.
                      </p>
                    ) : null}
                  </section>

                  {activeOrder.status === 'DELIVERED' ? (
                    <section
                      className="order-cancel-box"
                      style={{
                        borderColor: 'var(--brand-border, #E2E8F0)',
                        background: 'var(--surface, #FAFAFA)',
                      }}
                      aria-label="Verified Order Review"
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '8px',
                        }}
                      >
                        <h3 className="orders-section-heading" style={{ margin: 0 }}>
                          Verified Order Review
                        </h3>
                      </div>

                      {reviewSubmitted ? (
                        <div
                          className="cart-banner-success"
                          role="status"
                          style={{ padding: '8px 12px', fontSize: '13px' }}
                        >
                          ✓ Thank you! Your verified review has been submitted and published.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div
                            style={{
                              display: 'flex',
                              gap: '16px',
                              flexWrap: 'wrap',
                              fontSize: '13px',
                            }}
                          >
                            <label>
                              Food:
                              <select
                                value={foodRating}
                                onChange={(e) => setFoodRating(Number(e.target.value))}
                                style={{ marginLeft: '4px', padding: '2px 6px' }}
                              >
                                {[5, 4, 3, 2, 1].map((s) => (
                                  <option key={s} value={s}>
                                    {s} ★
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              Kitchen:
                              <select
                                value={restaurantRating}
                                onChange={(e) => setRestaurantRating(Number(e.target.value))}
                                style={{ marginLeft: '4px', padding: '2px 6px' }}
                              >
                                {[5, 4, 3, 2, 1].map((s) => (
                                  <option key={s} value={s}>
                                    {s} ★
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              Delivery:
                              <select
                                value={deliveryRating}
                                onChange={(e) => setDeliveryRating(Number(e.target.value))}
                                style={{ marginLeft: '4px', padding: '2px 6px' }}
                              >
                                {[5, 4, 3, 2, 1].map((s) => (
                                  <option key={s} value={s}>
                                    {s} ★
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <input
                            type="text"
                            className="cart-coupon-input"
                            placeholder="Share your dining experience (taste, temperature, packaging)..."
                            maxLength={500}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{
                              alignSelf: 'flex-start',
                              minHeight: '36px',
                              padding: '6px 14px',
                              fontSize: '13px',
                            }}
                            disabled={submittingReview || !reviewComment.trim()}
                            onClick={() => void handleReviewSubmit()}
                          >
                            {submittingReview ? 'Submitting…' : 'Submit Review'}
                          </button>
                        </div>
                      )}
                    </section>
                  ) : null}

                  <section aria-label="Append-Only Order Audit Events">
                    <h3 className="orders-section-heading">
                      Append-Only Event Ledger ({events.length})
                    </h3>
                    <ol className="order-events-ledger">
                      {events.map((evt) => (
                        <li key={evt.eventId} className="order-event-row">
                          <span className="order-event-type">{evt.eventType}</span>
                          <span className="order-event-note">{evt.note}</span>
                          <span className="order-event-time">
                            {formatShortTime(evt.occurredAt)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>

                  <div className="cart-footer-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onReorderItems(activeOrder)}
                    >
                      Reorder from {activeOrder.brandName}
                    </button>
                    {onOpenRestaurantProfile ? (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => onOpenRestaurantProfile(activeOrder)}
                      >
                        🏪 View {activeOrder.brandName} Kitchen Profile
                      </button>
                    ) : null}
                    <button type="button" className="btn btn-outline" onClick={onClose}>
                      Back to Kolkata Kitchens
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
